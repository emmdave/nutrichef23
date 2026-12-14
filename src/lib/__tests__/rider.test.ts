import { describe, expect, it } from "vitest";
import {
  areaOf,
  formatHours,
  formatKm,
  formatSeconds,
  greeting,
  hoursOnline,
  isProblemKind,
  jobSummary,
  navigateUrl,
  offerSecondsLeft,
  problemsFor,
  riderFee,
  riderMessage,
  roadKm,
  sharePercent,
  telHref,
  tripPhase,
  tripStep,
  tripTotals,
  type TripRecord,
} from "@/lib/rider/core";

const at = (iso: string) => new Date(iso);

describe("offer countdown", () => {
  it("counts whole seconds down to zero", () => {
    const expires = at("2026-12-14T15:00:25Z");
    expect(offerSecondsLeft(expires, at("2026-12-14T15:00:00Z"))).toBe(25);
    expect(offerSecondsLeft(expires, at("2026-12-14T15:00:24.2Z"))).toBe(1);
    expect(offerSecondsLeft(expires, at("2026-12-14T15:00:30Z"))).toBe(0);
  });
  it("reads like the canvas", () => {
    expect(formatSeconds(25)).toBe("0:25");
    expect(formatSeconds(65)).toBe("1:05");
    expect(formatSeconds(-3)).toBe("0:00");
  });
});

describe("distances", () => {
  it("applies the road multiplier and rounds to 0.1 km", () => {
    const km = roadKm({ lat: 6.4474, lng: 3.47 }, { lat: 6.44, lng: 3.49 }, 1.4);
    expect(km).toBeGreaterThan(3);
    expect(km).toBeLessThan(3.5);
    expect(roadKm(null, { lat: 6.44, lng: 3.49 }, 1.4)).toBeNull();
  });
  it("sums the whole job with a time for the vehicle", () => {
    expect(jobSummary(1.2, 3.4, "bike")).toBe("4.6 km · about 13 min");
    expect(jobSummary(null, 3.4, "bicycle")).toBe("3.4 km · about 17 min");
    expect(jobSummary(null, null, "bike")).toBeNull();
    expect(formatKm(12.4)).toBe("12 km");
  });
  it("shows only the area of a drop-off before accepting", () => {
    expect(areaOf("12 Admiralty Way, Ikate, Lagos")).toBe("Ikate");
    expect(areaOf("Plot 4, Lekki Phase 1")).toBe("Lekki Phase 1");
    expect(areaOf("12 Admiralty Way")).toBeNull();
    expect(areaOf("Victoria Island")).toBe("Victoria Island");
    expect(areaOf(null)).toBeNull();
  });
});

describe("rider pay", () => {
  it("keeps the rider's share of the fee (setting is NutriChef's cut)", () => {
    expect(riderFee(1000, 20)).toBe(800);
    expect(riderFee(1450, 20)).toBe(1160);
    expect(riderFee(1000, 0)).toBe(1000);
    expect(sharePercent(20)).toBe("80%");
    expect(sharePercent(12.5)).toBe("87.5%");
  });
});

describe("trip steps", () => {
  it("maps delivery status to the 3-step bar", () => {
    expect(tripPhase("rider_assigned")).toBe("to_kitchen");
    expect(tripPhase("picked_up")).toBe("to_customer");
    expect(tripPhase("on_the_way")).toBe("to_customer");
    expect(tripPhase("delivered")).toBe("done");
    expect(tripPhase("cancelled")).toBe("closed");
    expect(tripPhase("finding_rider")).toBe("closed");
    expect(tripStep("to_kitchen")).toBe(1);
    expect(tripStep("to_customer")).toBe(3);
  });
  it("offers the problems that fit the step", () => {
    const before = problemsFor("to_kitchen").map((p) => p.kind);
    const after = problemsFor("to_customer").map((p) => p.kind);
    expect(before).toContain("food_not_ready");
    expect(before).not.toContain("cant_reach_customer");
    expect(after).toContain("cant_reach_customer");
    expect(after).not.toContain("food_not_ready");
    expect(after).toContain("other");
    expect(isProblemKind("vehicle_problem")).toBe(true);
    expect(isProblemKind("flat_tyre")).toBe(false);
  });
  it("builds navigation and call links safely", () => {
    expect(navigateUrl({ lat: 6.44, lng: 3.49 }, null)).toContain("destination=6.44000,3.49000");
    expect(navigateUrl(null, "5 Admiralty Way, Lekki")).toContain("destination=5%20Admiralty%20Way%2C%20Lekki");
    expect(navigateUrl(null, null)).toBeNull();
    expect(telHref("+234 803 000 0001")).toBe("tel:+2348030000001");
    expect(telHref("javascript:alert(1)")).toBeNull();
    expect(telHref(null)).toBeNull();
  });
});

describe("hours online", () => {
  const now = at("2026-12-14T15:00:00Z");
  const dayStart = at("2026-12-13T23:00:00Z"); // midnight in Lagos
  it("clips shifts to today and counts an open one to now", () => {
    const h = hoursOnline(
      [
        { startedAt: "2026-12-13T22:00:00Z", endedAt: "2026-12-14T01:00:00Z" }, // 2h after midnight
        { startedAt: "2026-12-14T13:30:00Z", endedAt: null }, // 1.5h so far
      ],
      dayStart,
      now,
    );
    expect(h).toBe(3.5);
  });
  it("stops an open shift at the last check-in when the app was closed", () => {
    expect(hoursOnline([{ startedAt: "2026-12-14T13:00:00Z", endedAt: null }], dayStart, now, at("2026-12-14T14:00:00Z"))).toBe(1);
  });
  it("formats", () => {
    expect(formatHours(0)).toBe("0h");
    expect(formatHours(3.46)).toBe("3.5h");
    expect(formatHours(11.4)).toBe("11h");
  });
});

describe("weekly totals", () => {
  it("counts delivered trips since the start of the week", () => {
    const trips: TripRecord[] = [
      { status: "delivered", distanceKm: 4.6, deliveredAt: "2026-12-14T16:14:00Z", fee: 800 },
      { status: "delivered", distanceKm: 6.1, deliveredAt: "2026-12-14T14:40:00Z", fee: 960 },
      { status: "delivered", distanceKm: 3, deliveredAt: "2026-12-13T10:00:00Z", fee: 700 }, // last week (Sunday)
      { status: "cancelled", distanceKm: 2, deliveredAt: null, fee: 800 },
    ];
    expect(tripTotals(trips, at("2026-12-13T23:00:00Z"))).toEqual({ trips: 2, km: 10.7, earned: 1760 });
  });
});

describe("words", () => {
  it("greets by Lagos time", () => {
    expect(greeting(at("2026-12-14T08:00:00Z"))).toBe("Good morning"); // 9 AM
    expect(greeting(at("2026-12-14T14:00:00Z"))).toBe("Good afternoon");
    expect(greeting(at("2026-12-14T17:30:00Z"))).toBe("Good evening");
  });
  it("explains database errors without leaking them", () => {
    expect(riderMessage("offer_gone")).toBe("This delivery is no longer available.");
    expect(riderMessage("some internal thing")).toBe("Something went wrong. Please try again.");
  });
});
