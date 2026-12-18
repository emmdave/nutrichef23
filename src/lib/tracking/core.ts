// Order tracking: what the customer's tracking screen says for each order status, the arrival
// estimate and the rider's delivery-code results. Pure, so unit tested.

import type { Tone } from "@/components/ui/badge";

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "awaiting_chef"
  | "accepted"
  | "preparing"
  | "ready_for_pickup"
  | "rider_assigned"
  | "picked_up"
  | "arriving"
  | "delivered"
  | "cancelled"
  | "disputed"
  | "refunded";

export type VehicleType = "bike" | "bicycle" | "car";

export type LatLng = { lat: number; lng: number };

/** Orders still moving: the tracking screen refreshes itself while one of these is open. */
const ACTIVE: ReadonlySet<OrderStatus> = new Set([
  "pending_payment",
  "paid",
  "awaiting_chef",
  "accepted",
  "preparing",
  "ready_for_pickup",
  "rider_assigned",
  "picked_up",
  "arriving",
]);

export function isActive(status: OrderStatus): boolean {
  return ACTIVE.has(status);
}

/** The rider has the food and is heading to the customer. */
export function isOnTheWay(status: OrderStatus): boolean {
  return status === "picked_up" || status === "arriving";
}

/** The customer needs the code until the food is handed over (and not for a closed order). */
export function showsDeliveryCode(status: OrderStatus): boolean {
  return isActive(status) && status !== "pending_payment";
}

/** The rider card shows once a rider has accepted the delivery and until it's done. */
export function showsRider(status: OrderStatus): boolean {
  return status === "rider_assigned" || isOnTheWay(status);
}

// Status pill ------------------------------------------------------------------------

const BADGES: Record<OrderStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Awaiting payment", tone: "attention" },
  paid: { label: "Sent to kitchen", tone: "attention" },
  awaiting_chef: { label: "Awaiting kitchen", tone: "attention" },
  accepted: { label: "Accepted", tone: "warning" },
  preparing: { label: "Preparing", tone: "warning" },
  ready_for_pickup: { label: "Ready", tone: "warning" },
  rider_assigned: { label: "Rider assigned", tone: "warning" },
  picked_up: { label: "On the way", tone: "success" },
  arriving: { label: "On the way", tone: "success" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
  disputed: { label: "With support", tone: "info" },
  refunded: { label: "Refunded", tone: "danger" },
};

export function statusBadge(status: OrderStatus): { label: string; tone: Tone } {
  return BADGES[status] ?? { label: "Unknown", tone: "neutral" };
}

// Headline ---------------------------------------------------------------------------

/** The big line at the top of the sheet: "Arriving in 18 min", "Being prepared". */
export function headline(status: OrderStatus, etaMins: number | null): string {
  switch (status) {
    case "pending_payment":
      return "Waiting for payment";
    case "paid":
    case "awaiting_chef":
      return "Waiting for the kitchen";
    case "accepted":
    case "preparing":
      return "Being prepared";
    case "ready_for_pickup":
      return "Finding a rider";
    case "rider_assigned":
      return "Rider heading to the kitchen";
    case "picked_up":
    case "arriving":
      return etaMins == null ? "On the way" : etaMins <= 1 ? "Arriving now" : `Arriving in ${etaMins} min`;
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Order cancelled";
    case "disputed":
      return "Support is looking into it";
    case "refunded":
      return "Order refunded";
  }
}

// Timeline ---------------------------------------------------------------------------

export type StepState = "done" | "current" | "upcoming";
export type TrackingStep = { title: string; detail?: string; state: StepState };

/** How far along each status is: 0 confirmed, 1 prepared, 2 picked up, 3 delivered. */
const STAGE: Partial<Record<OrderStatus, number>> = {
  paid: 0,
  awaiting_chef: 0,
  accepted: 1,
  preparing: 1,
  ready_for_pickup: 2,
  rider_assigned: 2,
  picked_up: 2,
  arriving: 2,
  delivered: 4,
};

/**
 * The four steps from the canvas (Order confirmed → Meal prepared → Picked up by rider →
 * Delivered). Returns [] for orders that aren't being tracked (unpaid, cancelled, refunded, with
 * support): the screen explains those with a banner instead.
 */
export function trackingSteps(
  status: OrderStatus,
  { kitchen, area }: { kitchen: string; area: string | null },
): TrackingStep[] {
  const stage = STAGE[status];
  if (stage === undefined) return [];
  const state = (i: number): StepState => (i < stage ? "done" : i === stage ? "current" : "upcoming");

  return [
    {
      title: stage === 0 ? "Waiting for the kitchen" : "Order confirmed",
      detail: stage === 0 ? `${kitchen} will accept it shortly` : `${kitchen} accepted your order`,
      state: state(0),
    },
    {
      title: "Meal prepared",
      detail: stage === 1 ? "Being cooked now" : stage > 1 ? "Packed fresh and sealed" : undefined,
      state: state(1),
    },
    {
      title: "Picked up by rider",
      detail:
        status === "ready_for_pickup"
          ? "Finding a rider near the kitchen"
          : status === "rider_assigned"
            ? "Rider is heading to the kitchen"
            : isOnTheWay(status)
              ? area
                ? `Heading to ${area}`
                : "On the way to you"
              : undefined,
      state: state(2),
    },
    { title: "Delivered", detail: stage === 4 ? "Enjoy your meal" : undefined, state: state(3) },
  ];
}

// Arrival estimate -------------------------------------------------------------------

const EARTH_RADIUS_KM = 6371;

/** Straight-line distance in km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Average Lagos speeds in km/h, traffic included. A guess until real trip times exist. */
const SPEED_KMH: Record<VehicleType, number> = { bike: 22, car: 16, bicycle: 12 };

/** Minutes to ride `km` of road in Lagos traffic, at least 1. */
export function travelMinutes(km: number, vehicle: VehicleType | null): number {
  return Math.max(1, Math.ceil((km / SPEED_KMH[vehicle ?? "bike"]) * 60));
}

/**
 * Minutes until the rider arrives, from their last reported position. null when we can't say:
 * no position, no delivery coordinates, or the position is older than staleMins.
 */
export function etaMinutes({
  rider,
  riderAt,
  destination,
  vehicle,
  roadMultiplier,
  staleMins,
  now,
}: {
  rider: LatLng | null;
  riderAt: Date | null;
  destination: LatLng | null;
  vehicle: VehicleType | null;
  roadMultiplier: number;
  staleMins: number;
  now: Date;
}): number | null {
  if (!rider || !riderAt || !destination) return null;
  if (now.getTime() - riderAt.getTime() > staleMins * 60_000) return null;
  return travelMinutes(distanceKm(rider, destination) * roadMultiplier, vehicle);
}

/**
 * Where to draw the rider on the route, 0 (kitchen) to 1 (customer). Uses the live position when
 * there is one, otherwise a rough point for the status.
 */
export function routeProgress(status: OrderStatus, live: { rider: LatLng | null; pickup: LatLng | null; destination: LatLng | null }): number {
  if (status === "delivered") return 1;
  if (!isOnTheWay(status)) return 0;
  const { rider, pickup, destination } = live;
  if (rider && pickup && destination) {
    const total = distanceKm(pickup, destination);
    if (total > 0.05) return Math.min(0.95, Math.max(0.05, 1 - distanceKm(rider, destination) / total));
  }
  return status === "arriving" ? 0.8 : 0.4;
}

/** Google Maps directions from the rider to the customer (opens the app on phones). */
export function mapsDirectionsUrl(from: LatLng, to: LatLng): string {
  const p = (x: LatLng) => `${x.lat.toFixed(5)},${x.lng.toFixed(5)}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${p(from)}&destination=${p(to)}&travelmode=driving`;
}

export const VEHICLE_LABEL: Record<VehicleType, string> = { bike: "Motorbike", bicycle: "Bicycle", car: "Car" };

// Delivery code (rider side) ---------------------------------------------------------

export const DELIVERY_CODE_MAX_ATTEMPTS = 5;

export function isDeliveryCode(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]{4}$/.test(value);
}

export type VerifyOutcome =
  | { ok: true; result: "delivered" | "already_delivered"; message: string }
  | { ok: false; result: "wrong_code" | "locked" | "error"; message: string; attemptsLeft?: number };

/** Turn verify_delivery_code's answer (or error) into what the rider sees. */
export function verifyOutcome(row: { result: string; attempts_left: number | null } | null, error: string | null): VerifyOutcome {
  if (error) {
    const messages: Record<string, string> = {
      bad_code: "Enter the 4-digit code from the customer.",
      not_picked_up: "Mark the order as picked up before you complete it.",
      order_missing: "This order isn't assigned to you.",
      not_signed_in: "Please sign in again.",
      no_code: "This order has no delivery code. Contact support.",
    };
    return { ok: false, result: "error", message: messages[error] ?? "Something went wrong. Try again." };
  }
  switch (row?.result) {
    case "delivered":
      return { ok: true, result: "delivered", message: "Delivered. Thank you!" };
    case "already_delivered":
      return { ok: true, result: "already_delivered", message: "This order is already marked delivered." };
    case "wrong_code": {
      const left = row.attempts_left ?? 0;
      return {
        ok: false,
        result: "wrong_code",
        attemptsLeft: left,
        message: `That code isn't right. Ask the customer to check it in their app. ${left} ${left === 1 ? "try" : "tries"} left.`,
      };
    }
    case "locked":
      return { ok: false, result: "locked", attemptsLeft: 0, message: "Too many wrong codes. Contact support to finish this delivery." };
    default:
      return { ok: false, result: "error", message: "Something went wrong. Try again." };
  }
}
