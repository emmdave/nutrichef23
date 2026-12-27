import { describe, expect, it } from "vitest";
import {
  distanceKm,
  etaMinutes,
  headline,
  isActive,
  isDeliveryCode,
  mapsDirectionsUrl,
  routeProgress,
  showsDeliveryCode,
  showsRider,
  trackingSteps,
  verifyOutcome,
  type OrderStatus,
} from "@/lib/tracking/core";

const kitchen = { kitchen: "Chef Amara", area: "Lekki Phase 1" };
const states = (status: OrderStatus) => trackingSteps(status, kitchen).map((s) => s.state);

describe("trackingSteps", () => {
  it("matches the canvas while the rider is on the way", () => {
    const steps = trackingSteps("picked_up", kitchen);
    expect(steps.map((s) => s.title)).toEqual(["Order confirmed", "Meal prepared", "Picked up by rider", "Delivered"]);
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "current", "upcoming"]);
    expect(steps[0].detail).toBe("Chef Amara accepted your order");
    expect(steps[2].detail).toBe("Heading to Lekki Phase 1");
  });
  it("moves along with the order", () => {
    expect(states("awaiting_chef")).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
    expect(states("preparing")).toEqual(["done", "current", "upcoming", "upcoming"]);
    expect(states("ready_for_pickup")).toEqual(["done", "done", "current", "upcoming"]);
    expect(states("delivered")).toEqual(["done", "done", "done", "done"]);
  });
  it("has no steps for unpaid, cancelled, refunded or disputed orders", () => {
    for (const s of ["pending_payment", "cancelled", "refunded", "disputed"] as const) expect(trackingSteps(s, kitchen)).toEqual([]);
  });
});

describe("what the screen shows", () => {
  it("shows the code only while the order is paid and not yet handed over", () => {
    expect(showsDeliveryCode("awaiting_chef")).toBe(true);
    expect(showsDeliveryCode("arriving")).toBe(true);
    expect(showsDeliveryCode("pending_payment")).toBe(false);
    expect(showsDeliveryCode("delivered")).toBe(false);
    expect(showsDeliveryCode("cancelled")).toBe(false);
  });
  it("shows the rider from assignment until delivery", () => {
    expect(showsRider("ready_for_pickup")).toBe(false);
    expect(showsRider("rider_assigned")).toBe(true);
    expect(showsRider("picked_up")).toBe(true);
    expect(showsRider("delivered")).toBe(false);
  });
  it("keeps refreshing only active orders", () => {
    expect(isActive("preparing")).toBe(true);
    expect(isActive("delivered")).toBe(false);
  });
  it("headlines", () => {
    expect(headline("picked_up", 18)).toBe("Arriving in 18 min");
    expect(headline("arriving", 1)).toBe("Arriving now");
    expect(headline("picked_up", null)).toBe("On the way");
    expect(headline("preparing", null)).toBe("Being prepared");
  });
});

describe("arrival estimate", () => {
  const now = new Date("2026-12-14T13:00:00Z");
  const lekki = { lat: 6.4474, lng: 3.472 };
  const vi = { lat: 6.4281, lng: 3.4219 };
  const base = { destination: lekki, vehicle: "bike" as const, roadMultiplier: 1.4, staleMins: 10, now };

  it("measures distance", () => {
    expect(distanceKm(vi, lekki)).toBeGreaterThan(5.5);
    expect(distanceKm(vi, lekki)).toBeLessThan(6.2);
  });
  it("estimates minutes from a fresh position", () => {
    // ~5.9 km × 1.4 ≈ 8.3 km at 22 km/h ≈ 23 min
    expect(etaMinutes({ ...base, rider: vi, riderAt: new Date(now.getTime() - 60_000) })).toBe(23);
    expect(etaMinutes({ ...base, rider: lekki, riderAt: now })).toBe(1);
  });
  it("gives up on stale or missing positions", () => {
    expect(etaMinutes({ ...base, rider: vi, riderAt: new Date(now.getTime() - 11 * 60_000) })).toBeNull();
    expect(etaMinutes({ ...base, rider: null, riderAt: null })).toBeNull();
    expect(etaMinutes({ ...base, destination: null, rider: vi, riderAt: now })).toBeNull();
  });
  it("places the rider on the route", () => {
    expect(routeProgress("preparing", { rider: null, pickup: null, destination: null })).toBe(0);
    expect(routeProgress("delivered", { rider: null, pickup: null, destination: null })).toBe(1);
    expect(routeProgress("picked_up", { rider: null, pickup: vi, destination: lekki })).toBe(0.4);
    const mid = { lat: (vi.lat + lekki.lat) / 2, lng: (vi.lng + lekki.lng) / 2 };
    expect(routeProgress("picked_up", { rider: mid, pickup: vi, destination: lekki })).toBeCloseTo(0.5, 1);
  });
  it("links to Google Maps directions", () => {
    expect(mapsDirectionsUrl(vi, lekki)).toBe(
      "https://www.google.com/maps/dir/?api=1&origin=6.42810,3.42190&destination=6.44740,3.47200&travelmode=driving",
    );
  });
});

describe("delivery code (rider)", () => {
  it("accepts exactly four digits", () => {
    expect(isDeliveryCode("0421")).toBe(true);
    expect(isDeliveryCode("421")).toBe(false);
    expect(isDeliveryCode("12a4")).toBe(false);
    expect(isDeliveryCode(1234)).toBe(false);
  });
  it("explains each result", () => {
    expect(verifyOutcome({ result: "delivered", attempts_left: null }, null)).toMatchObject({ ok: true, result: "delivered" });
    expect(verifyOutcome({ result: "wrong_code", attempts_left: 1 }, null)).toMatchObject({ ok: false, attemptsLeft: 1 });
    expect(verifyOutcome({ result: "wrong_code", attempts_left: 1 }, null).message).toContain("1 try left");
    expect(verifyOutcome({ result: "wrong_code", attempts_left: 3 }, null).message).toContain("3 tries left");
    expect(verifyOutcome({ result: "locked", attempts_left: 0 }, null)).toMatchObject({ ok: false, result: "locked" });
    expect(verifyOutcome(null, "not_picked_up").message).toMatch(/picked up/);
    expect(verifyOutcome(null, "something_new").message).toBe("Something went wrong. Try again.");
  });
});
