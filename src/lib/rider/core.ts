// Rider app: offer countdown, trip steps, pay share, hours online, weekly totals, problem reports
// and what each database error means to the rider. Pure, so unit tested.

import { startOfLagosDay, startOfLagosWeek } from "@/lib/chef/core";
import { distanceKm, travelMinutes, type LatLng, type VehicleType } from "@/lib/tracking/core";

export type Availability = "available" | "busy" | "offline";
export type DeliveryStatus =
  | "finding_rider"
  | "rider_assigned"
  | "picked_up"
  | "on_the_way"
  | "delivered"
  | "cancelled"
  | "no_rider_available";

// Offer ------------------------------------------------------------------------------------------

/** Whole seconds left on an offer, never below 0. */
export function offerSecondsLeft(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000));
}

/** "0:25" */
export function formatSeconds(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Road km between two points (straight line times the dispatch road multiplier), or null. */
export function roadKm(from: LatLng | null, to: LatLng | null, multiplier: number): number | null {
  if (!from || !to) return null;
  return Math.round(distanceKm(from, to) * multiplier * 10) / 10;
}

/** "4.6 km · about 18 min" for the whole job: to the kitchen, then to the customer. */
export function jobSummary(pickupKm: number | null, tripKm: number | null, vehicle: VehicleType | null): string | null {
  const km = (pickupKm ?? 0) + (tripKm ?? 0);
  if (!km) return null;
  return `${formatKm(km)} · about ${travelMinutes(km, vehicle)} min`;
}

export function formatKm(km: number): string {
  return `${km < 10 ? (Math.round(km * 10) / 10).toFixed(1) : Math.round(km)} km`;
}

/**
 * The neighbourhood from an address for the offer card ("Drop off · Ikate"): the last part before
 * the city, so the full street stays off the offer until the rider accepts.
 */
export function areaOf(address: string | null | undefined): string | null {
  if (!address) return null;
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !/^(lagos|lagos state|nigeria)$/i.test(p));
  if (!parts.length) return null;
  const last = parts[parts.length - 1];
  // A lone street number or a street line ("12 Admiralty Way") says too much; keep the area only.
  return parts.length > 1 || !/\d/.test(last) ? last : null;
}

// Pay --------------------------------------------------------------------------------------------

/** The rider's share of a delivery fee, given NutriChef's cut in percent. Same rounding as the database. */
export function riderFee(deliveryFee: number, platformPercent: number): number {
  return Math.round(deliveryFee * (100 - platformPercent)) / 100;
}

/** "80%" */
export function sharePercent(platformPercent: number): string {
  const share = 100 - platformPercent;
  return `${Number.isInteger(share) ? share : share.toFixed(1)}%`;
}

// Trip -------------------------------------------------------------------------------------------

export type TripPhase = "to_kitchen" | "to_customer" | "done" | "closed";

export function tripPhase(status: DeliveryStatus): TripPhase {
  switch (status) {
    case "rider_assigned":
      return "to_kitchen";
    case "picked_up":
    case "on_the_way":
      return "to_customer";
    case "delivered":
      return "done";
    default:
      return "closed";
  }
}

/** Step for the 3-part bar on the trip screen: 1 to the kitchen, 2 picked up, 3 delivering. */
export function tripStep(phase: TripPhase): number {
  return phase === "to_kitchen" ? 1 : 3;
}

export const TRIP_STEP_LABELS = ["To kitchen", "Picked up", "Deliver"];

/** Google Maps directions to a point or, without a map pin, to an address. */
export function navigateUrl(to: LatLng | null, address: string | null): string | null {
  if (to) return `https://www.google.com/maps/dir/?api=1&destination=${to.lat.toFixed(5)},${to.lng.toFixed(5)}&travelmode=driving`;
  if (address) return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}&travelmode=driving`;
  return null;
}

/** "tel:+2348030000001", only for a plausible phone number. */
export function telHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const clean = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{7,15}$/.test(clean) ? `tel:${clean}` : null;
}

// Hours online -----------------------------------------------------------------------------------

export type Shift = { startedAt: string; endedAt: string | null };

/**
 * Hours online since `from`: each shift clipped to [from, now]. An open shift counts up to
 * `lastSeen` when given (the app was closed without going offline), otherwise to now.
 */
export function hoursOnline(shifts: Shift[], from: Date, now: Date, lastSeen: Date | null = null): number {
  let ms = 0;
  for (const s of shifts) {
    const start = Math.max(new Date(s.startedAt).getTime(), from.getTime());
    const end = Math.min(s.endedAt ? new Date(s.endedAt).getTime() : (lastSeen ?? now).getTime(), now.getTime());
    if (end > start) ms += end - start;
  }
  return ms / 3_600_000;
}

/** "0h", "2.5h", "11h" */
export function formatHours(hours: number): string {
  if (hours < 0.05) return "0h";
  return hours < 10 ? `${Math.round(hours * 10) / 10}h` : `${Math.round(hours)}h`;
}

// Totals -----------------------------------------------------------------------------------------

export type TripRecord = { status: DeliveryStatus; distanceKm: number | null; deliveredAt: string | null; fee: number | null };

/** Delivered trips and kilometres since a moment (today or this week). */
export function tripTotals(trips: TripRecord[], since: Date): { trips: number; km: number; earned: number } {
  let count = 0;
  let km = 0;
  let earned = 0;
  for (const t of trips) {
    if (t.status !== "delivered" || !t.deliveredAt || new Date(t.deliveredAt) < since) continue;
    count += 1;
    km += t.distanceKm ?? 0;
    earned += t.fee ?? 0;
  }
  return { trips: count, km: Math.round(km * 10) / 10, earned: Math.round(earned * 100) / 100 };
}

export { startOfLagosDay, startOfLagosWeek };

/** "Good morning" / "Good afternoon" / "Good evening" in Lagos time. */
export function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

// Problems ---------------------------------------------------------------------------------------

export type ProblemKind = "kitchen_closed" | "food_not_ready" | "cant_reach_customer" | "wrong_address" | "vehicle_problem" | "other";

export const PROBLEMS: { kind: ProblemKind; label: string; when: "before" | "after" | "any" }[] = [
  { kind: "food_not_ready", label: "The food isn't ready", when: "before" },
  { kind: "kitchen_closed", label: "The kitchen is closed or I can't find it", when: "before" },
  { kind: "cant_reach_customer", label: "I can't reach the customer", when: "after" },
  { kind: "wrong_address", label: "The address is wrong", when: "after" },
  { kind: "vehicle_problem", label: "Problem with my vehicle", when: "any" },
  { kind: "other", label: "Something else", when: "any" },
];

/** The problems that make sense at this point of the trip. */
export function problemsFor(phase: TripPhase): typeof PROBLEMS {
  const after = phase === "to_customer";
  return PROBLEMS.filter((p) => p.when === "any" || (after ? p.when === "after" : p.when === "before"));
}

export function isProblemKind(value: unknown): value is ProblemKind {
  return typeof value === "string" && PROBLEMS.some((p) => p.kind === value);
}

// Errors -----------------------------------------------------------------------------------------

const MESSAGES: Record<string, string> = {
  not_signed_in: "Please sign in again.",
  not_a_rider: "Your rider account isn't active.",
  bad_location: "Your phone sent a location we couldn't use. Try again.",
  offer_missing: "That delivery isn't offered to you.",
  offer_gone: "This delivery is no longer available.",
  already_on_trip: "Finish your current delivery first.",
  trip_missing: "This delivery isn't assigned to you.",
  not_at_this_step: "This delivery has moved on. Refresh to see where it is.",
  bad_problem: "Choose what went wrong.",
  cannot_hand_back: "You have the food already. Tell us what's wrong and support will call you.",
};

export function riderMessage(code: string | null | undefined): string {
  return (code && MESSAGES[code]) || "Something went wrong. Please try again.";
}

export function isKnownRiderError(code: string): boolean {
  return code in MESSAGES;
}
