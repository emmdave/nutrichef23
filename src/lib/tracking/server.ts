import "server-only";
import { createClient } from "@/lib/supabase/server";
import { etaMinutes, routeProgress, type LatLng, type OrderStatus, type VehicleType } from "./core";

export type OrderTracking = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  isTest: boolean;
  kitchenName: string;
  createdAt: string;
  scheduledFor: string | null;
  items: { id: string; name: string; quantity: number; unitPrice: number }[];
  totals: { subtotal: number; delivery: number; service: number; discount: number; total: number };
  delivery: { address: string; area: string | null; destination: LatLng | null; pickup: LatLng | null };
  /** The 4-digit code, and whether the rider has locked it with wrong tries. Only ever the customer's own. */
  code: { value: string; locked: boolean } | null;
  rider: { name: string; phone: string | null; vehicle: VehicleType | null; position: LatLng | null } | null;
  etaMins: number | null;
  progress: number;
};

const point = (lat: number | null | undefined, lng: number | null | undefined): LatLng | null =>
  typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;

/**
 * Everything the tracking screen shows for one of the signed-in customer's orders, or null if
 * the order doesn't exist or isn't theirs. Row-level security already limits what can be read;
 * the customer_id check also keeps riders and kitchens (who can read the order) out of this screen.
 */
export async function getOrderTracking(orderId: string, customerId: string): Promise<OrderTracking | null> {
  const supabase = await createClient();
  const [orderRes, itemsRes, codeRes, requestRes, configRes, addressRes] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_number, status, is_test, provider_name, customer_id, created_at, scheduled_for, subtotal, delivery_fee, service_fee, discount_amount, total, city, rider_name",
      )
      .eq("id", orderId)
      .maybeSingle(),
    supabase.from("order_items").select("id, name, quantity, unit_price").eq("order_id", orderId),
    supabase.from("order_delivery_codes").select("code, attempts").eq("order_id", orderId).maybeSingle(),
    supabase
      .from("delivery_requests")
      .select("pickup_lat, pickup_lng, assigned_rider_name, rider_phone, rider_vehicle, rider_lat, rider_lng, rider_location_at")
      .eq("order_id", orderId)
      .maybeSingle(),
    supabase.from("dispatch_config").select("road_distance_multiplier, stale_location_mins").maybeSingle(),
    // The address and map point are not readable from the orders table; this returns them to the
    // order's customer only (see migration 20261218000002_security_review.sql).
    supabase.rpc("order_delivery_details", { p_order_id: orderId }),
  ]);
  for (const r of [orderRes, itemsRes, codeRes, requestRes, addressRes]) {
    if (r.error) throw new Error(`Could not load order: ${r.error.message}`);
  }
  const order = orderRes.data;
  if (!order || order.customer_id !== customerId) return null;

  const status = order.status as OrderStatus;
  const req = requestRes.data;
  const where = addressRes.data?.[0];
  const destination = point(where?.delivery_lat, where?.delivery_lng);
  const pickup = point(req?.pickup_lat, req?.pickup_lng);
  const riderPosition = point(req?.rider_lat, req?.rider_lng);
  const riderName = req?.assigned_rider_name ?? order.rider_name;
  const vehicle = (req?.rider_vehicle ?? null) as VehicleType | null;
  const onTheWay = status === "picked_up" || status === "arriving";

  return {
    id: order.id,
    orderNumber: order.order_number,
    status,
    isTest: order.is_test,
    kitchenName: order.provider_name ?? "The kitchen",
    createdAt: order.created_at,
    scheduledFor: order.scheduled_for,
    items: (itemsRes.data ?? []).map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price) })),
    totals: {
      subtotal: Number(order.subtotal),
      delivery: Number(order.delivery_fee),
      service: Number(order.service_fee),
      discount: Number(order.discount_amount),
      total: Number(order.total),
    },
    delivery: {
      address: [where?.delivery_address, order.city].filter(Boolean).join(", "),
      area: where?.delivery_address ?? null,
      destination,
      pickup,
    },
    code: codeRes.data ? { value: codeRes.data.code, locked: codeRes.data.attempts >= 5 } : null,
    rider: riderName ? { name: riderName, phone: req?.rider_phone ?? null, vehicle, position: riderPosition } : null,
    etaMins: onTheWay
      ? etaMinutes({
          rider: riderPosition,
          riderAt: req?.rider_location_at ? new Date(req.rider_location_at) : null,
          destination,
          vehicle,
          roadMultiplier: Number(configRes.data?.road_distance_multiplier ?? 1.4),
          // An estimate from a position older than 10 minutes would mislead, whatever dispatch allows.
          staleMins: Math.min(10, configRes.data?.stale_location_mins ?? 10),
          now: new Date(),
        })
      : null,
    progress: routeProgress(status, { rider: riderPosition, pickup, destination }),
  };
}

export type OrderSummary = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  kitchenName: string;
  total: number;
  createdAt: string;
  isTest: boolean;
};

/** The signed-in customer's most recent orders, newest first. */
export async function listMyOrders(customerId: string, limit = 50): Promise<OrderSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_number, status, provider_name, total, created_at, is_test")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  return (data ?? []).map((o) => ({
    id: o.id,
    orderNumber: o.order_number,
    status: o.status as OrderStatus,
    kitchenName: o.provider_name ?? "Kitchen",
    total: Number(o.total),
    createdAt: o.created_at,
    isTest: o.is_test,
  }));
}
