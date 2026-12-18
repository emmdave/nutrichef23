// Monnify helpers with no network or secrets, so they can be tested on their own.
// API facts come from Monnify's published OpenAPI spec (developers.monnify.com):
//   POST /api/v1/auth/login                             Basic base64(apiKey:secretKey) -> responseBody.accessToken, expiresIn (s)
//   POST /api/v1/merchant/transactions/init-transaction -> responseBody.checkoutUrl, transactionReference
//   GET  /api/v2/transactions/{transactionReference}    -> paymentStatus, amountPaid, paymentReference, currency
//   GET  /api/v2/merchant/transactions/query?paymentReference=
//   POST /api/v2/disbursements/single                   -> responseBody.status (SUCCESS, PENDING_AUTHORIZATION, ...)
//   GET  /api/v2/disbursements/single/summary?reference=
//   GET  /api/v1/banks                                  -> [{ name, code }]
//   GET  /api/v2/disbursements/account/validate?accountNumber=&bankCode= -> accountName
// Webhooks carry "monnify-signature": hex HMAC-SHA512 of the raw body, keyed with the secret key.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MONNIFY_SANDBOX_URL = "https://sandbox.monnify.com";
export const MONNIFY_LIVE_URL = "https://api.monnify.com";

// Payment references ------------------------------------------------------------------------------
// Monnify needs a new paymentReference for every attempt, and checkout can start the same order again
// (place_order returns the existing order for a repeated checkout), so the reference carries the
// order or appointment id plus a random tail. The webhook reads the id back out of it.

export type PaymentTarget = { kind: "order" | "appointment"; id: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PAYMENT_REF = new RegExp(`^NC(O|A)-(${UUID})-[0-9a-z]{4,12}$`);

export function paymentReference(target: PaymentTarget, tail: string): string {
  return `NC${target.kind === "order" ? "O" : "A"}-${target.id}-${tail}`;
}

export function parsePaymentReference(ref: unknown): PaymentTarget | null {
  if (typeof ref !== "string") return null;
  const m = PAYMENT_REF.exec(ref);
  if (!m) return null;
  return { kind: m[1] === "O" ? "order" : "appointment", id: m[2] };
}

// Transfer references ------------------------------------------------------------------------------
// One reference per approval: the withdrawal id plus the time it was approved (or retried). Pressing
// Approve twice sends the same reference, which Monnify refuses as a duplicate (D05), so a partner
// can't be paid twice. A retry after a failure gets a new approval time and so a new reference.

const TRANSFER_REF = /^NCW-([0-9a-f]{32})-([0-9a-z]{1,12})$/;

export function transferReference(withdrawalId: string, approvedAt: string | Date): string {
  const t = Math.floor(new Date(approvedAt).getTime() / 1000);
  if (!Number.isFinite(t)) throw new Error("bad approval time");
  return `NCW-${withdrawalId.replace(/-/g, "").toLowerCase()}-${t.toString(36)}`;
}

export function parseTransferReference(ref: unknown): string | null {
  if (typeof ref !== "string") return null;
  const m = TRANSFER_REF.exec(ref);
  if (!m) return null;
  const h = m[1];
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Webhook signature --------------------------------------------------------------------------------

export function signBody(rawBody: string, secretKey: string): string {
  return createHmac("sha512", secretKey).update(rawBody, "utf8").digest("hex");
}

export function signatureMatches(rawBody: string, signature: string | null, secretKey: string): boolean {
  if (!signature || !secretKey) return false;
  const expected = Buffer.from(signBody(rawBody, secretKey), "utf8");
  const given = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

// Statuses -----------------------------------------------------------------------------------------

/** A collection that may be confirmed: Monnify says PAID (it refuses over/under payments by default). */
export function isPaid(paymentStatus: unknown): boolean {
  return paymentStatus === "PAID";
}

export type TransferOutcome = "paid" | "failed" | "waiting_otp" | "pending";

export function transferOutcome(status: unknown): TransferOutcome {
  switch (status) {
    case "SUCCESS":
    case "COMPLETED":
      return "paid";
    case "FAILED":
    case "REVERSED":
    case "EXPIRED":
    case "OTP_EMAIL_DISPATCH_FAILED":
      return "failed";
    case "PENDING_AUTHORIZATION":
      return "waiting_otp";
    default:
      return "pending"; // PENDING, AWAITING_PROCESSING, IN_PROGRESS: Monnify's webhook settles it later
  }
}

/** Naira amounts from Monnify come as numbers or strings like "100.00". */
export function toAmount(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

// Banks --------------------------------------------------------------------------------------------
// Partners type their bank's name on the application ("GTBank"), but a transfer needs Monnify's bank
// code, so the name is matched against Monnify's own bank list.

const BANK_WORDS = new Set(["bank", "plc", "limited", "ltd", "nigeria", "ng", "of", "the", "mfb", "microfinance", "psb", "digital", "services"]);

const BANK_ALIASES: Record<string, string> = {
  gtb: "guaranty trust",
  gtbank: "guaranty trust",
  gtco: "guaranty trust",
  uba: "united for africa",
  fcmb: "first city monument",
  firstbank: "first",
  fbn: "first",
  stanbic: "stanbic ibtc",
  ibtc: "stanbic ibtc",
  zenithbank: "zenith",
  accessbank: "access",
  palmpay: "palmpay",
  opay: "opay",
  moniepoint: "moniepoint",
  kuda: "kuda",
};

export function normaliseBankName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !BANK_WORDS.has(w))
    .join(" ");
}

export type MonnifyBank = { name: string; code: string };

export type BankMatch = { ok: true; bank: MonnifyBank } | { ok: false; reason: "no_match" | "ambiguous" };

export function matchBank(input: string | null | undefined, banks: MonnifyBank[]): BankMatch {
  const raw = normaliseBankName(input ?? "");
  if (!raw) return { ok: false, reason: "no_match" };
  const key = BANK_ALIASES[raw.replace(/ /g, "")] ?? raw;
  const list = banks.map((b) => ({ bank: b, n: normaliseBankName(b.name) })).filter((b) => b.n);

  const exact = list.filter((b) => b.n === key);
  if (exact.length === 1) return { ok: true, bank: exact[0].bank };
  if (exact.length > 1) return { ok: false, reason: "ambiguous" };

  const starts = list.filter((b) => b.n.startsWith(`${key} `));
  if (starts.length === 1) return { ok: true, bank: starts[0].bank };
  if (starts.length > 1) return { ok: false, reason: "ambiguous" };

  const words = list.filter((b) => ` ${b.n} `.includes(` ${key} `));
  if (words.length === 1) return { ok: true, bank: words[0].bank };
  return { ok: false, reason: words.length > 1 ? "ambiguous" : "no_match" };
}

// Account names ------------------------------------------------------------------------------------
// Monnify pays only to the name its account check returns. Before paying, that name must share at
// least two words (or every word, for a one-word name) with the name the partner gave us, so a
// mistyped account number can't send a partner's money to a stranger.

function nameWords(name: string): string[] {
  return Array.from(new Set(name.toLowerCase().replace(/[^a-z ]+/g, " ").split(/\s+/).filter((w) => w.length > 1)));
}

export function accountNamesAgree(given: string | null | undefined, fromBank: string | null | undefined): boolean {
  const a = nameWords(given ?? "");
  const b = new Set(nameWords(fromBank ?? ""));
  if (!a.length || !b.size) return false;
  const shared = a.filter((w) => b.has(w)).length;
  return shared >= Math.min(2, a.length, b.size);
}
