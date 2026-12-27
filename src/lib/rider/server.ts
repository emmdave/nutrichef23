import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { LatLng, VehicleType } from "@/lib/tracking/core";
import type { LedgerEntry, Withdrawal } from "@/lib/chef/core";
import {
  areaOf,
  hoursOnline,
  roadKm,
  startOfLagosDay,
  startOfLagosWeek,
  tripTotals,
  type Availability,
  type DeliveryStatus,
  type Shift,
  type TripRecord,
} from "./core";

// Everything here reads as the signed-in rider, so row-level security keeps it to deliveries offered
// or assigned to them and their own earnings. Callers pass the session's user id; queries filter on it.

const point = (lat: number | null | undefined, lng: number | null | undefined): LatLng | null =>
  typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;

export type RiderOffer = {
  id: string;
  orderNumber: string;
  fee: number;
  expiresAt: string;
  offeredAt: string | null;
  pickupName: string;
  pickupArea: string | null;
  pickupKm: number | null;
  dropArea: string | null;
  tripKm: number | null;
  isFruitAndBlend: boolean;
};

export type RiderHome = {
  name: string;
  availability: Availability;
  vehicle: VehicleType;
  offer: RiderOffer | null;
  activeTripId: string | null;
  today: { earned: number; deliveries: number; hours: number };
  busyArea: { area: string; requests: number } | null;
};

type Config = { roadMultiplier: number; staleMins: number };

async function dispatchConfig(): Promise<Config> {
  const supabase = await createClient();
  const { data } = await supabase.from("dispatch_config").select("road_distance_multiplier, stale_location_mins").maybeSingle();
  return { roadMultiplier: Number(data?.road_distance_multiplier ?? 1.4), staleMins: data?.stale_location_mins ?? 30 };
}

export async function getRiderHome(userId: string, now: Date): Promise<RiderHome> {
  const supabase = await createClient();
  const dayStart = startOfLagosDay(now);
  const [profile, status, offers, ledger, delivered, shifts, busy, config] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    supabase.from("rider_status").select("availability, vehicle_type, lat, lng, location_updated_at, active_delivery_id, last_seen_at").eq("user_id", userId).maybeSingle(),
    supabase
      .from("delivery_requests")
      .select("id, order_number, rider_fee, delivery_fee, offer_expires_at, offered_at, provider_name, pickup_address, pickup_lat, pickup_lng, drop_area, distance_km, vendor_type")
      .eq("offered_rider_id", userId)
      .eq("status", "finding_rider")
      .order("offered_at", { ascending: false })
      .limit(1),
    supabase.from("ledger_entries").select("eligible_amount, status").eq("subject_user_id", userId).eq("subject_type", "rider").gte("created_at", dayStart.toISOString()).limit(500),
    supabase.from("delivery_requests").select("id", { count: "exact", head: true }).eq("assigned_rider_id", userId).eq("status", "delivered").gte("delivered_at", dayStart.toISOString()),
    supabase.from("rider_shifts").select("started_at, ended_at").eq("user_id", userId).or(`ended_at.is.null,ended_at.gte.${dayStart.toISOString()}`).limit(100),
    supabase.rpc("rider_busy_area"),
    dispatchConfig(),
  ]);
  for (const r of [profile, status, offers, ledger, delivered, shifts]) if (r.error) throw new Error(`Could not load rider home: ${r.error.message}`);

  const s = status.data;
  const riderAt = s?.location_updated_at && now.getTime() - new Date(s.location_updated_at).getTime() < config.staleMins * 60_000 ? point(s.lat, s.lng) : null;
  const o = offers.data?.[0];
  const offer: RiderOffer | null =
    o && o.offer_expires_at
      ? {
          id: o.id,
          orderNumber: o.order_number,
          fee: Number(o.rider_fee ?? o.delivery_fee ?? 0),
          expiresAt: o.offer_expires_at,
          offeredAt: o.offered_at,
          pickupName: o.provider_name,
          pickupArea: areaOf(o.pickup_address),
          pickupKm: roadKm(riderAt, point(o.pickup_lat, o.pickup_lng), config.roadMultiplier),
          dropArea: o.drop_area,
          tripKm: o.distance_km === null ? null : Number(o.distance_km),
          isFruitAndBlend: o.vendor_type === "fruit_and_blend",
        }
      : null;
  const shiftRows: Shift[] = (shifts.data ?? []).map((x) => ({ startedAt: x.started_at, endedAt: x.ended_at }));

  return {
    name: profile.data?.full_name?.trim() || "Rider",
    availability: (s?.availability ?? "offline") as Availability,
    vehicle: (s?.vehicle_type ?? "bike") as VehicleType,
    offer,
    activeTripId: s?.active_delivery_id ?? null,
    today: {
      earned: (ledger.data ?? []).filter((e) => e.status !== "reversed").reduce((sum, e) => sum + Number(e.eligible_amount), 0),
      deliveries: delivered.count ?? 0,
      hours: hoursOnline(shiftRows, dayStart, now, s?.last_seen_at ? new Date(s.last_seen_at) : null),
    },
    // Demand data is a nice-to-have; a failure here never breaks Home.
    busyArea: !busy.error && busy.data?.[0] ? { area: busy.data[0].area, requests: busy.data[0].requests } : null,
  };
}

// Trip -----------------------------------------------------------------------------------------

export type RiderTrip = {
  id: string;
  orderId: string;
  orderNumber: string;
  status: DeliveryStatus;
  isTest: boolean;
  fee: number;
  kitchen: { name: string; address: string | null; position: LatLng | null; phone: string | null };
  customer: {
    firstName: string | null;
    address: string | null;
    landmark: string | null;
    instructions: string | null;
    phone: string | null;
    position: LatLng | null;
  };
  itemCount: number;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  rider: { position: LatLng | null; vehicle: VehicleType | null };
  roadMultiplier: number;
};

/** One of the rider's deliveries, or null if it isn't theirs (offers are not trips). */
export async function getTrip(userId: string, requestId: string): Promise<RiderTrip | null> {
  const supabase = await createClient();
  const { data: r, error } = await supabase
    .from("delivery_requests")
    .select("id, order_id, order_number, status, assigned_rider_id, rider_fee, delivery_fee, provider_name, provider_user_id, vendor_type, pickup_address, pickup_lat, pickup_lng, drop_area, accepted_at, picked_up_at, delivered_at, rider_lat, rider_lng, rider_vehicle")
    .eq("id", requestId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the delivery: ${error.message}`);
  if (!r || r.assigned_rider_id !== userId) return null;

  const [order, contact, items, config, kitchenPhone] = await Promise.all([
    supabase.from("orders").select("recipient_name, is_test").eq("id", r.order_id).maybeSingle(),
    // The customer's phone, address and map point: only while this rider's delivery is open
    // (migration 20261218000002_security_review.sql). After delivery this returns no row.
    supabase.rpc("order_delivery_details", { p_order_id: r.order_id }),
    supabase.from("order_items").select("quantity").eq("order_id", r.order_id),
    dispatchConfig(),
    r.vendor_type === "fruit_and_blend"
      ? supabase.from("vendor_profiles").select("phone").eq("user_id", r.provider_user_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (order.error) throw new Error(`Could not load the order: ${order.error.message}`);
  if (contact.error) throw new Error(`Could not load the order: ${contact.error.message}`);
  if (items.error) throw new Error(`Could not load the order: ${items.error.message}`);
  const o = order.data;
  const c = contact.data?.[0];

  return {
    id: r.id,
    orderId: r.order_id,
    orderNumber: r.order_number,
    status: r.status as DeliveryStatus,
    isTest: o?.is_test ?? false,
    fee: Number(r.rider_fee ?? r.delivery_fee ?? 0),
    kitchen: {
      name: r.provider_name,
      address: r.pickup_address,
      position: point(r.pickup_lat, r.pickup_lng),
      phone: (kitchenPhone.data as { phone?: string | null } | null)?.phone ?? null,
    },
    customer: {
      firstName: o?.recipient_name?.trim().split(/\s+/)[0] || null,
      address: c ? [c.delivery_address, c.city].filter(Boolean).join(", ") || null : r.drop_area,
      landmark: c?.landmark ?? null,
      instructions: c?.delivery_instructions ?? null,
      phone: c?.recipient_phone ?? null,
      position: point(c?.delivery_lat, c?.delivery_lng),
    },
    itemCount: (items.data ?? []).reduce((s, i) => s + i.quantity, 0),
    acceptedAt: r.accepted_at,
    pickedUpAt: r.picked_up_at,
    deliveredAt: r.delivered_at,
    rider: { position: point(r.rider_lat, r.rider_lng), vehicle: (r.rider_vehicle ?? null) as VehicleType | null },
    roadMultiplier: config.roadMultiplier,
  };
}

// Trips and earnings -----------------------------------------------------------------------------

export type TripSummary = TripRecord & {
  id: string;
  orderNumber: string;
  kitchenName: string;
  dropArea: string | null;
  acceptedAt: string | null;
};

/** The rider's deliveries, newest first. */
export async function listTrips(userId: string, limit = 50): Promise<TripSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("delivery_requests")
    .select("id, order_number, status, provider_name, drop_area, distance_km, rider_fee, accepted_at, delivered_at, created_at")
    .eq("assigned_rider_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load your trips: ${error.message}`);
  return (data ?? []).map((t) => ({
    id: t.id,
    orderNumber: t.order_number,
    status: t.status as DeliveryStatus,
    kitchenName: t.provider_name,
    dropArea: t.drop_area,
    distanceKm: t.distance_km === null ? null : Number(t.distance_km),
    fee: t.rider_fee === null ? null : Number(t.rider_fee),
    acceptedAt: t.accepted_at,
    deliveredAt: t.delivered_at,
  }));
}

export type RiderEarnings = {
  entries: (LedgerEntry & { distanceKm: number | null; area: string | null })[];
  withdrawals: Withdrawal[];
  week: { trips: number; km: number; earned: number };
  platformPercent: number;
  payoutAccount: string | null;
};

export async function getRiderEarnings(userId: string, now: Date): Promise<RiderEarnings> {
  const supabase = await createClient();
  const weekStart = startOfLagosWeek(now);
  const [ledger, withdrawals, trips, rate, payout] = await Promise.all([
    supabase
      .from("ledger_entries")
      .select("id, source_id, note, eligible_amount, paid_amount, fee_rate, status, is_test, created_at")
      .eq("subject_user_id", userId)
      .eq("subject_type", "rider")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("withdrawals").select("id, amount, status, created_at").eq("subject_user_id", userId).order("created_at", { ascending: false }).limit(30),
    supabase
      .from("delivery_requests")
      .select("order_id, status, distance_km, delivered_at, rider_fee, drop_area")
      .eq("assigned_rider_id", userId)
      .eq("status", "delivered")
      .order("delivered_at", { ascending: false })
      .limit(500),
    supabase.from("commission_rates").select("rate_percent").eq("subject_type", "rider").maybeSingle(),
    supabase.from("payout_settings").select("account_number").eq("user_id", userId).maybeSingle(),
  ]);
  for (const r of [ledger, withdrawals, trips, rate, payout]) if (r.error) throw new Error(`Could not load earnings: ${r.error.message}`);

  const byOrder = new Map((trips.data ?? []).map((t) => [t.order_id, t]));
  const records: TripRecord[] = (trips.data ?? []).map((t) => ({
    status: t.status as DeliveryStatus,
    distanceKm: t.distance_km === null ? null : Number(t.distance_km),
    deliveredAt: t.delivered_at,
    fee: t.rider_fee === null ? null : Number(t.rider_fee),
  }));

  return {
    entries: (ledger.data ?? []).map((e) => {
      const trip = byOrder.get(e.source_id);
      return {
        id: e.id,
        orderNumber: e.note?.startsWith("Order ") ? e.note.slice(6) : null,
        net: Number(e.eligible_amount),
        paid: Number(e.paid_amount),
        feeRate: e.fee_rate === null ? null : Number(e.fee_rate),
        status: e.status,
        isTest: e.is_test,
        createdAt: e.created_at,
        distanceKm: trip?.distance_km == null ? null : Number(trip.distance_km),
        area: trip?.drop_area ?? null,
      };
    }),
    withdrawals: (withdrawals.data ?? []).map((w) => ({ id: w.id, amount: Number(w.amount), status: w.status, createdAt: w.created_at })),
    week: tripTotals(records, weekStart),
    platformPercent: rate.data ? Number(rate.data.rate_percent) : 0,
    payoutAccount: payout.data?.account_number ?? null,
  };
}
