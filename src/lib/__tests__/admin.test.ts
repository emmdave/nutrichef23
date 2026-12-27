import { describe, expect, it } from "vitest";
import {
  activityLine,
  adminMessage,
  adminStatusBadge,
  ageFrom,
  canCancel,
  CHECKLISTS,
  checklistComplete,
  cleanChecked,
  expiryLabel,
  orderTabFromParam,
  parseNavCounts,
  parseOverview,
  periodFromParam,
  periodRange,
  queueFilterFromParam,
  searchPattern,
  sortRiders,
  waitingLabel,
  type RiderOption,
} from "@/lib/admin/core";
import { csvCell, csvLine } from "@/lib/admin/report";

// Tue 15 Dec 2026, 14:10 in Lagos (UTC+1).
const NOW = new Date("2026-12-15T13:10:00Z");

describe("periods", () => {
  it("reads only known periods", () => {
    expect(periodFromParam("7d")).toBe("7d");
    expect(periodFromParam("1y")).toBe("today");
    expect(periodFromParam(undefined)).toBe("today");
  });
  it("starts today at Lagos midnight", () => {
    expect(periodRange("today", NOW).from.toISOString()).toBe("2026-12-14T23:00:00.000Z");
    expect(periodRange("7d", NOW).from.toISOString()).toBe("2026-12-08T23:00:00.000Z");
    expect(periodRange("30d", NOW).to).toBe(NOW);
  });
});

describe("overview data", () => {
  it("parses the overview JSON defensively", () => {
    const s = parseOverview({ orders: 3, gross_sales: "15000.50", queue: { chef: 2, rider: 1 }, oldest_application: "2026-12-13T10:00:00Z" });
    expect(s.orders).toBe(3);
    expect(s.grossSales).toBe(15000.5);
    expect(s.queue).toEqual({ chef: 2, dietitian: 0, fruit_and_blend: 0, rider: 1 });
    expect(s.oldestApplication).toBe("2026-12-13T10:00:00Z");
    expect(parseOverview(null).orders).toBe(0);
    expect(parseNavCounts({ orders: 3, verification: "7" })).toEqual({ orders: 3, verification: 7 });
    expect(parseNavCounts("nope")).toEqual({ orders: 0, verification: 0 });
  });
});

describe("waiting times", () => {
  it("reads like the canvas", () => {
    expect(waitingLabel(new Date(NOW.getTime() - 22 * 60000), NOW)).toBe("22 min");
    expect(waitingLabel(new Date(NOW.getTime() - 62 * 60000), NOW)).toBe("1 h");
    expect(waitingLabel(new Date(NOW.getTime() - 80 * 60000), NOW)).toBe("1 h 20 min");
    expect(waitingLabel(new Date(NOW.getTime() - 50 * 3600000), NOW)).toBe("2 days");
    expect(waitingLabel(new Date(NOW.getTime() + 60000), NOW)).toBe("0 min");
  });
});

describe("orders", () => {
  it("reads tabs", () => {
    expect(orderTabFromParam("attention")).toBe("attention");
    expect(orderTabFromParam("x")).toBe("live");
  });
  it("lets operations cancel only before handover", () => {
    expect(canCancel("preparing")).toBe(true);
    expect(canCancel("picked_up")).toBe(true);
    expect(canCancel("delivered")).toBe(false);
    expect(canCancel("cancelled")).toBe(false);
    expect(canCancel("pending_payment")).toBe(false);
  });
  it("shows the wait on the status pill", () => {
    const base = { refundStatus: "none", findingRiderSince: null, kitchenNotifiedAt: null };
    expect(adminStatusBadge({ ...base, status: "ready_for_pickup", findingRiderSince: new Date(NOW.getTime() - 22 * 60000).toISOString() }, NOW)).toEqual({
      label: "Finding rider · 22 min",
      tone: "danger",
    });
    expect(adminStatusBadge({ ...base, status: "awaiting_chef", kitchenNotifiedAt: new Date(NOW.getTime() - 6 * 60000).toISOString() }, NOW).label).toBe(
      "Awaiting kitchen · 6 min",
    );
    expect(adminStatusBadge({ ...base, status: "cancelled", refundStatus: "pending" }, NOW).label).toBe("Cancelled · refund due");
    expect(adminStatusBadge({ ...base, status: "picked_up" }, NOW).label).toBe("On the way");
  });
  it("makes search text safe for a filter", () => {
    expect(searchPattern("NC-1051")).toBe("%NC-1051%");
    expect(searchPattern("Amara's Kitchen")).toBe("%Amara's Kitchen%");
    expect(searchPattern("a,b),or(x.eq.1")).toBe("%a b or x eq 1%");
    expect(searchPattern("x")).toBeNull();
    expect(searchPattern(42)).toBeNull();
  });
  it("puts free, near riders first", () => {
    const r = (id: string, km: number | null, onTrip = false): RiderOption => ({ id, name: id, vehicle: "Motorbike", km, onTrip, seenAt: null });
    expect(sortRiders([r("far", 3.4), r("busy", 0.5, true), r("unknown", null), r("near", 1.8)]).map((x) => x.id)).toEqual(["near", "far", "unknown", "busy"]);
  });
});

describe("verification", () => {
  it("keeps only the role's checklist keys", () => {
    expect(cleanChecked("chef", ["id_matches", "kitchen_safe", "made_up", "id_matches", 3])).toEqual(["id_matches", "kitchen_safe"]);
    expect(cleanChecked("rider", "id_matches")).toEqual([]);
  });
  it("needs every item ticked", () => {
    expect(checklistComplete("chef", ["id_matches", "certificate_valid"])).toBe(false);
    expect(checklistComplete("chef", CHECKLISTS.chef.map((c) => c.key))).toBe(true);
  });
  it("matches the database checklist keys", () => {
    // private.review_checklist in 20261215000002_admin_operations.sql
    expect(CHECKLISTS.chef.map((c) => c.key)).toEqual(["id_matches", "certificate_valid", "kitchen_safe"]);
    expect(CHECKLISTS.fruit_and_blend.map((c) => c.key)).toEqual(["id_matches", "certificate_valid", "prep_area_safe"]);
    expect(CHECKLISTS.rider.map((c) => c.key)).toEqual(["id_matches", "vehicle_matches", "licence_checked"]);
    expect(CHECKLISTS.dietitian.map((c) => c.key)).toEqual(["id_matches", "licence_valid", "qualification_valid"]);
  });
  it("reads queue filters", () => {
    expect(queueFilterFromParam("renewals")).toBe("renewals");
    expect(queueFilterFromParam("admin")).toBe("all");
  });
  it("labels expiry dates", () => {
    expect(expiryLabel("2027-06-30", NOW)).toEqual({ label: "Expires 30 Jun 2027", state: "ok" });
    expect(expiryLabel("2026-12-20", NOW)?.state).toBe("soon");
    expect(expiryLabel("2026-12-01", NOW)).toEqual({ label: "Expired 1 Dec 2026", state: "expired" });
    expect(expiryLabel(null, NOW)).toBeNull();
    expect(expiryLabel("soon", NOW)).toBeNull();
  });
  it("works out age", () => {
    expect(ageFrom("1990-12-16", NOW)).toBe(35);
    expect(ageFrom("1990-12-15", NOW)).toBe(36);
    expect(ageFrom(null, NOW)).toBeNull();
  });
});

describe("activity and errors", () => {
  it("describes admin actions", () => {
    expect(activityLine("application.approved", { applicant: "Amara Obi" })).toBe("approved Amara Obi");
    expect(activityLine("delivery.rider_assigned", { order_number: "NC-1039" })).toBe("gave a rider to #NC-1039");
    expect(activityLine("settings.changed", {})).toBe("settings changed");
  });
  it("words database errors", () => {
    expect(adminMessage("cannot_review_own_application")).toMatch(/own application/);
    expect(adminMessage("whatever")).toBe("Something went wrong. Please try again.");
  });
});

describe("csv", () => {
  it("quotes and defuses formulas", () => {
    expect(csvCell('Mama "Ada"')).toBe('"Mama ""Ada"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-500)).toBe("-500");
    expect(csvLine(["a,b", null, 3])).toBe('"a,b",,3');
  });
});
