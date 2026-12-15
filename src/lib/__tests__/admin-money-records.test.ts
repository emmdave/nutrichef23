import { describe, expect, it } from "vitest";
import { ledgerCheck, maskedAccount, parseNumber, parsePayoutTab, settingsFromRow, validateSettings } from "@/lib/admin-money/core";
import {
  adminWhen,
  auditAction,
  auditCsv,
  auditDetails,
  auditQuery,
  auditRecord,
  csvCell,
  customerStatus,
  daysAgo,
  maskPhone,
  parseAuditFilters,
  parseCustomerParams,
  type AuditEntry,
} from "@/lib/admin-records/core";

const at = (s: string) => new Date(s);

describe("payouts", () => {
  it("falls back to the waiting tab", () => {
    expect(parsePayoutTab("failed")).toBe("failed");
    expect(parsePayoutTab("nope")).toBe("waiting");
    expect(parsePayoutTab(undefined)).toBe("waiting");
  });

  it("shows only the last 4 of an account", () => {
    expect(maskedAccount("GTBank", "4821")).toBe("GTBank ••4821");
    expect(maskedAccount(null, "")).toBe("No account");
  });

  it("labels the ledger check, and drops it once paid", () => {
    expect(ledgerCheck({ ledgerOk: true, status: "requested" })).toEqual({ label: "Matches earnings", ok: true });
    expect(ledgerCheck({ ledgerOk: false, status: "requested" })).toEqual({ label: "More than balance", ok: false });
    expect(ledgerCheck({ ledgerOk: false, status: "completed" })).toBeNull();
  });
});

describe("fees & settings", () => {
  const good = {
    chefRate: "10",
    fruitAndBlendRate: "12.5",
    dietitianRate: "10",
    riderShare: "80",
    serviceFee: "500",
    deliveryBaseFee: "1,000",
    riderOfferSecs: "25",
    alertAfterOffers: "4",
    reminderDays: "14",
    hideOnExpiry: "on",
  };

  it("reads typed numbers with commas and symbols", () => {
    expect(parseNumber("1,000")).toBe(1000);
    expect(parseNumber("₦500")).toBe(500);
    expect(parseNumber("12.5%")).toBe(12.5);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("-3")).toBeNull();
  });

  it("builds the database payload, rider share as typed", () => {
    const { payload, errors } = validateSettings(good);
    expect(errors).toEqual({});
    expect(payload).toEqual({
      chef_rate: 10,
      fruit_and_blend_rate: 12.5,
      dietitian_rate: 10,
      rider_share: 80,
      service_fee: 500,
      delivery_base_fee: 1000,
      rider_offer_secs: 25,
      alert_after_offers: 4,
      reminder_days: 14,
      hide_on_expiry: true,
    });
  });

  it("confirms rates only when ticked, and an unticked box turns hiding off", () => {
    expect(validateSettings({ ...good, confirmRates: "on" }).payload?.confirm_rates).toBe(true);
    expect(validateSettings({ ...good, hideOnExpiry: null }).payload?.hide_on_expiry).toBe(false);
  });

  it("flags each bad field", () => {
    const { payload, errors } = validateSettings({ ...good, chefRate: "150", riderOfferSecs: "5", serviceFee: "500.5" });
    expect(payload).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(["chefRate", "riderOfferSecs", "serviceFee"]);
  });

  it("turns NutriChef's delivery share into the rider's share", () => {
    const s = settingsFromRow({ chef_rate: 10, rider_platform_rate: 20, unconfirmed: ["chef"], service_fee: 500, service_fee_type: "fixed", hide_on_expiry: true });
    expect(s.riderShare).toBe(80);
    expect(s.unconfirmed).toEqual(["chef"]);
    expect(s.serviceFeeIsPercent).toBe(false);
  });
});

describe("audit log", () => {
  const entry = (over: Partial<AuditEntry>): AuditEntry => ({
    id: 1,
    at: "2026-12-15T14:22:00Z",
    actorName: "David Oluwatobi",
    actorEmail: "david@example.com",
    isSystem: false,
    action: "withdrawal.approved",
    targetType: "withdrawal",
    targetId: "w1",
    details: {},
    ...over,
  });

  it("parses filters with safe defaults", () => {
    expect(parseAuditFilters({})).toEqual({ q: "", who: "everyone", action: "", days: 7, page: 1 });
    expect(parseAuditFilters({ who: "system", action: "withdrawal.", days: "all", page: "3", q: " NC-1044 " })).toEqual({
      q: "NC-1044",
      who: "system",
      action: "withdrawal.",
      days: null,
      page: 3,
    });
    expect(parseAuditFilters({ who: "hacker", action: "drop table", days: "9", page: "-4" })).toEqual({ q: "", who: "everyone", action: "", days: 7, page: 1 });
  });

  it("keeps defaults out of the query string", () => {
    expect(auditQuery(parseAuditFilters({}))).toBe("");
    expect(auditQuery(parseAuditFilters({ days: "all" }), { page: 2 })).toBe("?days=all&page=2");
  });

  it("labels known and unknown actions", () => {
    expect(auditAction("withdrawal.held")).toEqual({ label: "Held payout", tone: "attention" });
    expect(auditAction("menu.price_changed")).toEqual({ label: "Price changed", tone: "neutral" });
  });

  it("describes a settings change and a released earning", () => {
    expect(auditDetails(entry({ action: "settings.changed", details: { changes: { rider_offer_secs: [30, 25], service_fee: [500, 400] } } }))).toBe(
      "Rider offer time 30 s → 25 s · Service fee ₦500 → ₦400",
    );
    expect(auditDetails(entry({ action: "settings.changed", details: { changes: { "dispatch_config.rider_offer_secs": [30, 25] } } }))).toBe("Rider offer time 30 s → 25 s");
    const released = entry({ action: "earnings.released", isSystem: true, details: { payee: "Amara's Kitchen", net: 6300, note: "Order NC-1031" } });
    expect(auditRecord(released)).toBe("Order NC-1031 · Amara's Kitchen");
    expect(auditDetails(released)).toBe("₦6,300 after fee");
  });

  it("writes a CSV that spreadsheets can't run as a formula", () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    const csv = auditCsv([entry({ details: { payee: "Amara", amount: 48600 } })]);
    expect(csv.split("\r\n")[0]).toBe("Time (UTC),Who,Email,Action,Record,Details,Target type,Target id");
    expect(csv).toContain("David Oluwatobi,david@example.com,Approved payout,Amara,\"₦48,600\"");
  });
});

describe("customers", () => {
  it("masks phone numbers in the list", () => {
    expect(maskPhone("+2348031235678")).toBe("+234 803 ••• 5678");
    expect(maskPhone(null)).toBe("—");
  });

  it("shows suspension before complaints", () => {
    expect(customerStatus({ suspended: true, openComplaints: 2 }).label).toBe("Suspended");
    expect(customerStatus({ suspended: false, openComplaints: 1 }).label).toBe("Open complaint");
    expect(customerStatus({ suspended: false, openComplaints: 0 }).label).toBe("Active");
  });

  it("ignores a malformed customer id", () => {
    expect(parseCustomerParams({ id: "1; drop" }).id).toBeNull();
    expect(parseCustomerParams({ id: "00000000-0000-4000-8000-000000000011" }).id).toBe("00000000-0000-4000-8000-000000000011");
  });
});

describe("admin times (Lagos)", () => {
  const now = at("2026-12-15T15:40:00Z");
  it("says today, yesterday or the date", () => {
    expect(adminWhen(at("2026-12-15T14:22:00Z"), now)).toBe("Today, 3:22 PM");
    expect(adminWhen(at("2026-12-14T23:30:00Z"), now)).toBe("Today, 12:30 AM");
    expect(adminWhen(at("2026-12-14T17:40:00Z"), now)).toBe("Yesterday, 6:40 PM");
    expect(adminWhen(at("2026-12-08T08:12:00Z"), now)).toBe("8 Dec, 9:12 AM");
  });
  it("counts days ago", () => {
    expect(daysAgo(at("2026-12-12T10:00:00Z"), now)).toBe("3 days ago");
    expect(daysAgo(at("2026-12-01T10:00:00Z"), now)).toBe("2 weeks ago");
  });
});
