import { describe, expect, it } from "vitest";
import {
  accountNamesAgree,
  isPaid,
  matchBank,
  parsePaymentReference,
  parseTransferReference,
  paymentReference,
  signatureMatches,
  signBody,
  toAmount,
  transferOutcome,
  transferReference,
} from "@/lib/payments/monnify-core";
import { isPublicPath } from "@/lib/auth/redirects";

const ORDER = "3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b";

describe("payment references", () => {
  it("round-trips orders and appointments", () => {
    const o = paymentReference({ kind: "order", id: ORDER }, "a1b2c3d4e5");
    expect(o).toBe(`NCO-${ORDER}-a1b2c3d4e5`);
    expect(parsePaymentReference(o)).toEqual({ kind: "order", id: ORDER });
    expect(parsePaymentReference(paymentReference({ kind: "appointment", id: ORDER }, "zz99"))).toEqual({ kind: "appointment", id: ORDER });
  });
  it("rejects anything else", () => {
    for (const bad of [null, 42, "", `NCX-${ORDER}-abcd`, `NCO-${ORDER}`, `NCO-${ORDER}-ab`, `NCO-${ORDER.toUpperCase()}-abcd`, `xNCO-${ORDER}-abcd`]) {
      expect(parsePaymentReference(bad)).toBeNull();
    }
  });
});

describe("transfer references", () => {
  it("is the same for the same approval and new for a retry", () => {
    const a = transferReference(ORDER, "2026-12-18T10:00:00.123Z");
    expect(transferReference(ORDER, "2026-12-18T10:00:00.900Z")).toBe(a);
    expect(transferReference(ORDER, "2026-12-18T11:00:00Z")).not.toBe(a);
    expect(parseTransferReference(a)).toBe(ORDER);
    expect(a.length).toBeLessThanOrEqual(50);
  });
  it("rejects other references", () => {
    expect(parseTransferReference("WD-ABCDEF1234")).toBeNull();
    expect(parseTransferReference(undefined)).toBeNull();
  });
});

describe("webhook signature", () => {
  it("is HMAC-SHA512 of the raw body with the secret key", () => {
    const body = '{"eventType":"SUCCESSFUL_TRANSACTION","eventData":{"amountPaid":5000.00}}';
    const sig = signBody(body, "secret");
    expect(sig).toMatch(/^[0-9a-f]{128}$/);
    expect(signatureMatches(body, sig, "secret")).toBe(true);
    expect(signatureMatches(body, sig.toUpperCase(), "secret")).toBe(true);
    expect(signatureMatches(body, sig, "other")).toBe(false);
    expect(signatureMatches(body.replace("5000.00", "5000"), sig, "secret")).toBe(false);
    expect(signatureMatches(body, null, "secret")).toBe(false);
    expect(signatureMatches(body, "abc", "secret")).toBe(false);
  });
});

describe("statuses and amounts", () => {
  it("confirms only PAID", () => {
    expect(isPaid("PAID")).toBe(true);
    for (const s of ["OVERPAID", "PARTIALLY_PAID", "PENDING", "FAILED", undefined]) expect(isPaid(s)).toBe(false);
  });
  it("maps transfer states", () => {
    expect(transferOutcome("SUCCESS")).toBe("paid");
    expect(transferOutcome("COMPLETED")).toBe("paid");
    expect(transferOutcome("FAILED")).toBe("failed");
    expect(transferOutcome("REVERSED")).toBe("failed");
    expect(transferOutcome("EXPIRED")).toBe("failed");
    expect(transferOutcome("PENDING_AUTHORIZATION")).toBe("waiting_otp");
    expect(transferOutcome("PENDING")).toBe("pending");
    expect(transferOutcome("IN_PROGRESS")).toBe("pending");
  });
  it("reads naira amounts", () => {
    expect(toAmount("100.00")).toBe(100);
    expect(toAmount(4650.5)).toBe(4650.5);
    expect(toAmount("abc")).toBeNull();
    expect(toAmount(-1)).toBeNull();
    expect(toAmount(null)).toBeNull();
  });
});

describe("banks", () => {
  const banks = [
    { name: "Access bank", code: "044" },
    { name: "Access Bank (Diamond)", code: "063" },
    { name: "Guaranty Trust Bank", code: "058" },
    { name: "United Bank for Africa", code: "033" },
    { name: "First Bank of Nigeria", code: "011" },
    { name: "First City Monument Bank", code: "214" },
    { name: "Zenith Bank", code: "057" },
    { name: "Kuda Microfinance Bank", code: "50211" },
    { name: "OPay Digital Services Limited", code: "999992" },
    { name: "Moniepoint Microfinance Bank", code: "50515" },
    { name: "Globus Bank", code: "00103" },
    { name: "Globus Microfinance Bank", code: "50999" },
  ];
  const code = (n: string) => {
    const m = matchBank(n, banks);
    return m.ok ? m.bank.code : m.reason;
  };
  it("matches what partners type", () => {
    expect(code("GTBank")).toBe("058");
    expect(code("GTB")).toBe("058");
    expect(code("Guaranty Trust Bank Plc")).toBe("058");
    expect(code("UBA")).toBe("033");
    expect(code("First Bank")).toBe("011");
    expect(code("FirstBank")).toBe("011");
    expect(code("FCMB")).toBe("214");
    expect(code("zenith")).toBe("057");
    expect(code("Access Bank")).toBe("044");
    expect(code("Kuda")).toBe("50211");
    expect(code("Kuda MFB")).toBe("50211");
    expect(code("Opay")).toBe("999992");
    expect(code("Moniepoint MFB")).toBe("50515");
  });
  it("refuses to guess", () => {
    expect(code("")).toBe("no_match");
    expect(code("Bank")).toBe("no_match");
    expect(code("Wema")).toBe("no_match");
    expect(code("Globus")).toBe("ambiguous");
  });
});

describe("account names", () => {
  it("needs the bank's name to agree with the partner's", () => {
    expect(accountNamesAgree("Ada Okafor", "OKAFOR ADA CHIOMA")).toBe(true);
    expect(accountNamesAgree("Ada C. Okafor", "Okafor Ada")).toBe(true);
    expect(accountNamesAgree("Mama Put Kitchen", "MAMA PUT KITCHEN ENTERPRISES")).toBe(true);
    expect(accountNamesAgree("Ada Okafor", "Bola Okafor")).toBe(false);
    expect(accountNamesAgree("Ada Okafor", "John Smith")).toBe(false);
    expect(accountNamesAgree(null, "Ada Okafor")).toBe(false);
    expect(accountNamesAgree("Ada Okafor", "")).toBe(false);
  });
});

describe("webhook path", () => {
  it("is reachable without signing in; the return page isn't", () => {
    expect(isPublicPath("/api/payments/monnify/webhook")).toBe(true);
    expect(isPublicPath("/api/payments/monnify/return")).toBe(false);
  });
});
