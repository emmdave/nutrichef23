import { describe, expect, it } from "vitest";
import {
  chefShare,
  documentState,
  earningsSummary,
  formatCountdown,
  formatOpeningHours,
  formatRate,
  isOwnDishPhoto,
  isOwnVerificationPath,
  kitchenBadge,
  maskedAccount,
  minutesLeft,
  prepProgress,
  respondBy,
  startOfLagosDay,
  startOfLagosWeek,
  tabFor,
  validateDish,
  validateHours,
  weekBars,
  type DocumentRecord,
  type LedgerEntry,
} from "@/lib/chef/core";

const at = (iso: string) => new Date(iso);

describe("tabs", () => {
  it("puts each status under the canvas tabs", () => {
    expect(tabFor("awaiting_chef")).toBe("new");
    expect(tabFor("paid")).toBe("new");
    expect(tabFor("preparing")).toBe("preparing");
    expect(tabFor("ready_for_pickup")).toBe("ready");
    expect(tabFor("rider_assigned")).toBe("ready");
    expect(tabFor("delivered")).toBe("done");
    expect(tabFor("cancelled")).toBe("done");
    expect(tabFor("pending_payment")).toBeNull();
  });
});

describe("timing", () => {
  const now = at("2026-12-14T15:40:00Z");
  it("counts minutes left and lateness", () => {
    expect(minutesLeft(at("2026-12-14T15:52:00Z"), now)).toBe(12);
    expect(minutesLeft(at("2026-12-14T15:35:00Z"), now)).toBe(-5);
    expect(minutesLeft(null, now)).toBeNull();
  });
  it("labels the badge like the canvas", () => {
    expect(kitchenBadge("preparing", { minutes: 12 }).label).toBe("Preparing · 12 min left");
    expect(kitchenBadge("preparing", { minutes: -5 })).toEqual({ label: "Running 5 min late", tone: "danger" });
    expect(kitchenBadge("rider_assigned", { riderName: "Musa" }).label).toBe("Ready · rider on the way");
    expect(kitchenBadge("ready_for_pickup").label).toBe("Ready · finding a rider");
  });
  it("tracks prep progress between accept and ready-by", () => {
    expect(prepProgress(at("2026-12-14T15:30:00Z"), at("2026-12-14T15:50:00Z"), now)).toBeCloseTo(0.5);
    expect(prepProgress(at("2026-12-14T15:00:00Z"), at("2026-12-14T15:10:00Z"), now)).toBe(1);
    expect(prepProgress(null, null, now)).toBe(0);
  });
  it("counts down the response window", () => {
    expect(respondBy(at("2026-12-14T15:40:00Z"), 3)?.toISOString()).toBe("2026-12-14T15:43:00.000Z");
    expect(formatCountdown(160_000)).toBe("2:40");
    expect(formatCountdown(-5)).toBe("0:00");
  });
});

describe("money", () => {
  it("takes the commission from the food subtotal only, like the database", () => {
    expect(chefShare(9700, 10)).toBe(8730);
    expect(chefShare(11800, 12.5)).toBe(10325);
    expect(chefShare(333, 10)).toBe(299.7);
    expect(formatRate(10)).toBe("10%");
    expect(formatRate(12.5)).toBe("12.5%");
  });

  const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
    id: Math.random().toString(),
    orderNumber: "NC-1",
    net: 1000,
    paid: 0,
    feeRate: 10,
    status: "eligible",
    isTest: false,
    createdAt: "2026-12-14T10:00:00Z",
    ...over,
  });

  it("never counts test orders as withdrawable", () => {
    const s = earningsSummary(
      [entry({ net: 8730 }), entry({ net: 5000, isTest: true }), entry({ net: 6300, paid: 6300, status: "paid" }), entry({ net: 900, status: "reversed" })],
      [{ id: "w", amount: 1000, status: "processing", createdAt: "2026-12-14T10:00:00Z" }],
      [10100],
      10,
    );
    expect(s.available).toBe(7730);
    expect(s.pending).toBe(9090);
    expect(s.test).toBe(5000);
  });

  it("holds back withdrawals still waiting for finance, not failed ones", () => {
    const s = earningsSummary(
      [entry({ net: 10000 })],
      [
        { id: "a", amount: 1000, status: "requested", createdAt: "2026-12-14T10:00:00Z" },
        { id: "b", amount: 2000, status: "on_hold", createdAt: "2026-12-14T10:00:00Z" },
        { id: "c", amount: 4000, status: "failed", createdAt: "2026-12-14T10:00:00Z" },
      ],
      [],
      10,
    );
    expect(s.available).toBe(7000);
  });

  it("buckets the week Monday to Sunday in Lagos time", () => {
    const now = at("2026-12-18T10:00:00Z"); // Friday
    expect(startOfLagosWeek(now).toISOString()).toBe("2026-12-13T23:00:00.000Z"); // Mon 00:00 Lagos
    expect(startOfLagosDay(at("2026-12-14T23:30:00Z")).toISOString()).toBe("2026-12-14T23:00:00.000Z");
    const bars = weekBars(
      [
        entry({ net: 100, createdAt: "2026-12-13T23:30:00Z" }), // Mon 00:30 Lagos
        entry({ net: 200, createdAt: "2026-12-18T09:00:00Z" }), // Fri
        entry({ net: 999, createdAt: "2026-12-13T22:30:00Z" }), // last Sunday
        entry({ net: 50, createdAt: "2026-12-18T09:00:00Z", isTest: true }),
      ],
      now,
      { includeTest: false },
    );
    expect(bars.map((b) => b.amount)).toEqual([100, 0, 0, 0, 200, 0, 0]);
    expect(bars.find((b) => b.isToday)?.day).toBe("Fri");
  });

  it("masks the payout account", () => {
    expect(maskedAccount("0123456789", null)).toBe("Bank ••6789");
    expect(maskedAccount("12", null)).toBeNull();
  });
});

describe("documents", () => {
  const today = at("2026-12-14T12:00:00Z");
  const doc = (over: Partial<DocumentRecord>): DocumentRecord => ({
    kind: "food_handler_certificate",
    status: "approved",
    expiresAt: null,
    reviewNote: null,
    createdAt: "2026-06-01T00:00:00Z",
    ...over,
  });
  it("warns 30 days before expiry, as in the canvas", () => {
    expect(documentState([doc({ expiresAt: "2026-12-26" })], today)).toMatchObject({ state: "expiring", daysLeft: 12 });
    expect(documentState([doc({ expiresAt: "2027-06-01" })], today).state).toBe("approved");
    expect(documentState([doc({ expiresAt: "2026-12-01" })], today).state).toBe("expired");
    expect(documentState([], today).state).toBe("missing");
  });
  it("shows a renewal as in review while the old one still counts", () => {
    const s = documentState([doc({ expiresAt: "2026-12-26" }), doc({ status: "submitted", createdAt: "2026-12-14T09:00:00Z" })], today);
    expect(s.state).toBe("pending");
    expect(s.daysLeft).toBe(12);
  });
  it("passes on the reviewer's note when a document is not accepted", () => {
    expect(documentState([doc({ status: "rejected", reviewNote: "Blurry", createdAt: "2026-12-14T09:00:00Z" })], today)).toMatchObject({ state: "rejected", note: "Blurry" });
  });
  it("only accepts uploads in the chef's own verification folder", () => {
    const u = "5f607182-93a4-4b5c-8d6e-7f8091a2b3c4";
    expect(isOwnVerificationPath(`${u}/verification/food_handler_certificate-abcdef12.pdf`, u, "food_handler_certificate")).toBe(true);
    expect(isOwnVerificationPath(`other/verification/food_handler_certificate-abcdef12.pdf`, u, "food_handler_certificate")).toBe(false);
    expect(isOwnVerificationPath(`${u}/verification/../x/id_card-abcdef12.pdf`, u, "id_card")).toBe(false);
    expect(isOwnVerificationPath(`${u}/verification/id_card-abcdef12.exe`, u, "id_card")).toBe(false);
  });
});

describe("hours", () => {
  it("formats like the canvas", () => {
    expect(formatOpeningHours(["mon", "tue", "wed", "thu", "fri", "sat"], "10:00:00", "20:00:00")).toBe("Mon–Sat, 10am–8pm");
    expect(formatOpeningHours(["sat", "mon", "wed"], "09:30", "21:00")).toBe("Mon, Wed, Sat, 9:30am–9pm");
    expect(formatOpeningHours(["mon", "tue", "wed", "thu", "fri", "sat", "sun"], "12:00", "23:00")).toBe("Every day, 12pm–11pm");
    expect(formatOpeningHours([], "10:00", "20:00")).toBeNull();
  });
  it("checks the times", () => {
    expect(validateHours({ days: ["mon"], opensAt: "20:00", closesAt: "10:00" }).error).toMatch(/after/);
    expect(validateHours({ days: ["mon", "bad"], opensAt: "10:00", closesAt: "20:00" }).value).toEqual({ opening_days: ["mon"], opens_at: "10:00", closes_at: "20:00" });
    expect(validateHours({ days: [], opensAt: "", closesAt: "" }).value).toEqual({ opening_days: [], opens_at: null, closes_at: null });
  });
});

describe("dishes", () => {
  it("accepts a normal dish", () => {
    const { value } = validateDish({ name: " Jollof rice ", price: "₦4,500", calories: "620", prep_minutes: "25", is_available: "on" });
    expect(value).toMatchObject({ name: "Jollof rice", price: 4500, calories: 620, prep_minutes: 25, stock_quantity: null, is_available: true });
  });
  it("rejects bad prices and numbers", () => {
    expect(validateDish({ name: "X Y", price: "50" }).errors.price).toBeTruthy();
    expect(validateDish({ name: "Rice", price: "4500.50" }).errors.price).toBeTruthy();
    expect(validateDish({ name: "Rice", price: "4500", calories: "-3" }).errors.calories).toBeTruthy();
    expect(validateDish({ name: "Rice", price: "4500", prep_minutes: "2" }).errors.prep_minutes).toBeTruthy();
    expect(validateDish({ name: "", price: "4500" }).errors.name).toBeTruthy();
  });
  it("only keeps dish photos from the chef's own folder in our bucket", () => {
    const base = "https://lkxpbjbccjfavatngbgu.supabase.co";
    const u = "5f607182-93a4-4b5c-8d6e-7f8091a2b3c4";
    expect(isOwnDishPhoto(`${base}/storage/v1/object/public/public-media/${u}/dishes/abcdef1234.jpg`, base, u)).toBe(true);
    expect(isOwnDishPhoto(`${base}/storage/v1/object/public/public-media/someone/dishes/abcdef1234.jpg`, base, u)).toBe(false);
    expect(isOwnDishPhoto(`https://evil.example/storage/v1/object/public/public-media/${u}/dishes/abcdef1234.jpg`, base, u)).toBe(false);
  });
});
