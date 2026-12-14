import { describe, expect, it } from "vitest";
import {
  checkoutErrorMessage,
  formatScheduled,
  isSchedulable,
  normaliseNigerianPhone,
  orderTotals,
  parseLagosLocal,
  scheduleWindow,
  serviceFee,
  toLagosLocal,
  validateAddress,
} from "@/lib/checkout/core";

describe("orderTotals", () => {
  it("matches the canvas: ₦9,700 + ₦1,000 delivery + ₦500 service = ₦11,200", () => {
    expect(orderTotals([{ price: 4500, quantity: 1 }, { price: 5200, quantity: 1 }], 1000, { type: "fixed", value: 500 })).toEqual({
      subtotal: 9700,
      delivery: 1000,
      service: 500,
      total: 11200,
    });
  });
  it("supports a percentage service fee and no fee", () => {
    expect(serviceFee({ type: "percentage", value: 5 }, 9700)).toBe(485);
    expect(serviceFee(null, 9700)).toBe(0);
  });
});

describe("scheduling in Lagos time", () => {
  const now = new Date("2026-12-14T13:20:00Z"); // 2:20 PM in Lagos
  it("reads datetime-local values as Lagos time", () => {
    expect(parseLagosLocal("2026-12-14T18:30")?.toISOString()).toBe("2026-12-14T17:30:00.000Z");
    expect(toLagosLocal(new Date("2026-12-14T17:30:00Z"))).toBe("2026-12-14T18:30");
  });
  it.each([null, "", "tomorrow", "2026-12-14 18:30", "2026-13-40T99:99"])("rejects %j", (v) => expect(parseLagosLocal(v)).toBeNull());
  it("offers 45 minutes to 7 days ahead, starting on a quarter hour", () => {
    expect(scheduleWindow(now)).toEqual({ min: "2026-12-14T15:15", max: "2026-12-21T14:20" });
  });
  it("accepts times inside the window only", () => {
    expect(isSchedulable(new Date("2026-12-14T14:15:00Z"), now)).toBe(true);
    expect(isSchedulable(new Date("2026-12-14T13:40:00Z"), now)).toBe(false);
    expect(isSchedulable(new Date("2026-12-22T13:20:00Z"), now)).toBe(false);
  });
  it("formats today, tomorrow and later dates", () => {
    expect(formatScheduled(new Date("2026-12-14T17:30:00Z"), now)).toBe("Today, 6:30 PM");
    expect(formatScheduled(new Date("2026-12-15T11:00:00Z"), now)).toBe("Tomorrow, 12:00 PM");
    expect(formatScheduled(new Date("2026-12-18T08:00:00Z"), now)).toBe("Fri 18 Dec, 9:00 AM");
  });
});

describe("addresses", () => {
  it.each([
    ["0803 123 4567", "+2348031234567"],
    ["+234 803 123 4567", "+2348031234567"],
    ["2349061234567", "+2349061234567"],
    ["(0701) 234-5678", "+2347012345678"],
  ])("normalises %s", (input, out) => expect(normaliseNigerianPhone(input)).toBe(out));
  it.each(["12345", "0603 123 4567", "+44 7700 900123", ""])("rejects %s", (v) => expect(normaliseNigerianPhone(v)).toBeNull());

  it("validates and tidies an address", () => {
    const { value, errors } = validateAddress({ fullAddress: "  12   Admiralty Way ", city: "Lekki", recipientPhone: "08031234567", label: 4 });
    expect(errors).toEqual({});
    expect(value).toMatchObject({ fullAddress: "12 Admiralty Way", city: "Lekki", recipientPhone: "+2348031234567", label: "" });
  });
  it("explains what is missing", () => {
    expect(Object.keys(validateAddress({ fullAddress: "x" }).errors).sort()).toEqual(["city", "fullAddress", "recipientPhone"]);
  });
});

describe("checkoutErrorMessage", () => {
  it("turns database codes into sentences and has a fallback", () => {
    expect(checkoutErrorMessage("kitchen_closed")).toMatch(/closed/);
    expect(checkoutErrorMessage("something else")).toMatch(/couldn't place/);
    expect(checkoutErrorMessage(undefined)).toMatch(/couldn't place/);
  });
});
