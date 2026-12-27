import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import {
  MONNIFY_LIVE_URL,
  MONNIFY_SANDBOX_URL,
  paymentReference,
  type MonnifyBank,
  type PaymentTarget,
} from "./monnify-core";
import type { PaymentProvider, PaymentStart } from "./types";

/**
 * Monnify (Moniepoint) for card and bank-transfer payments, and for sending partner withdrawals.
 *
 * Settings, all server only (see README, "Monnify"):
 *   MONNIFY_API_KEY, MONNIFY_SECRET_KEY, MONNIFY_CONTRACT_CODE   from Monnify's dashboard, Developer
 *   MONNIFY_BASE_URL                https://sandbox.monnify.com (testing) or https://api.monnify.com (live)
 *   MONNIFY_WALLET_ACCOUNT_NUMBER   the Monnify wallet withdrawals are paid from (payouts only)
 *   APP_URL                         optional, e.g. https://nutrichef.ng; else taken from the request
 *
 * Checkout uses it only when PAYMENT_PROVIDER=monnify. Money is confirmed only by
 * src/lib/payments/settle.ts after asking Monnify about the transaction, never by the browser.
 */

export type MonnifyConfig = {
  apiKey: string;
  secretKey: string;
  contractCode: string;
  baseUrl: string;
  walletAccountNumber: string | null;
  live: boolean;
};

export function monnifyConfig(): MonnifyConfig | null {
  const apiKey = process.env.MONNIFY_API_KEY?.trim();
  const secretKey = process.env.MONNIFY_SECRET_KEY?.trim();
  const contractCode = process.env.MONNIFY_CONTRACT_CODE?.trim();
  const baseUrl = (process.env.MONNIFY_BASE_URL?.trim() || MONNIFY_SANDBOX_URL).replace(/\/+$/, "");
  if (!apiKey || !secretKey || !contractCode) return null;
  if (baseUrl !== MONNIFY_SANDBOX_URL && baseUrl !== MONNIFY_LIVE_URL) return null;
  return {
    apiKey,
    secretKey,
    contractCode,
    baseUrl,
    walletAccountNumber: process.env.MONNIFY_WALLET_ACCOUNT_NUMBER?.trim() || null,
    live: baseUrl === MONNIFY_LIVE_URL,
  };
}

/** True when checkout runs through Monnify (and so withdrawals are sent through it too). */
export function monnifyIsActive(): boolean {
  return process.env.PAYMENT_PROVIDER?.trim().toLowerCase() === "monnify" && monnifyConfig() !== null;
}

// HTTP ---------------------------------------------------------------------------------------------

export class MonnifyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
  }
}

type Envelope<T> = { requestSuccessful?: boolean; responseMessage?: string; responseCode?: string | number; responseBody?: T };

let token: { value: string; expires: number; key: string } | null = null;

async function call<T>(config: MonnifyConfig, path: string, init: { method?: "GET" | "POST"; body?: unknown; auth?: string } = {}): Promise<T> {
  const res = await fetch(config.baseUrl + path, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      Authorization: init.auth ?? `Bearer ${await accessToken(config)}`,
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  let data: Envelope<T> | null = null;
  try {
    data = (await res.json()) as Envelope<T>;
  } catch {
    data = null;
  }
  if (!res.ok || !data || data.requestSuccessful === false || data.responseBody === undefined) {
    const code = data?.responseCode != null ? String(data.responseCode) : null;
    throw new MonnifyError(data?.responseMessage || `Monnify answered ${res.status}`, res.status, code);
  }
  return data.responseBody;
}

async function accessToken(config: MonnifyConfig): Promise<string> {
  const key = `${config.baseUrl}|${config.apiKey}`;
  if (token && token.key === key && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${config.apiKey}:${config.secretKey}`).toString("base64");
  const body = await call<{ accessToken: string; expiresIn: number }>(config, "/api/v1/auth/login", {
    method: "POST",
    auth: `Basic ${basic}`,
  });
  if (!body?.accessToken) throw new MonnifyError("Monnify sign-in gave no token", 500, null);
  token = { value: body.accessToken, expires: Date.now() + Math.max(60, Number(body.expiresIn) || 300) * 1000, key };
  return token.value;
}

// Collections --------------------------------------------------------------------------------------

export type MonnifyTransaction = {
  transactionReference: string;
  paymentReference: string;
  amountPaid: string | number;
  totalPayable?: string | number;
  paymentStatus: string;
  currency?: string;
  paymentMethod?: string;
};

export function getTransaction(config: MonnifyConfig, transactionReference: string) {
  return call<MonnifyTransaction>(config, `/api/v2/transactions/${encodeURIComponent(transactionReference)}`);
}

export function getTransactionByPaymentReference(config: MonnifyConfig, ref: string) {
  return call<MonnifyTransaction>(config, `/api/v2/merchant/transactions/query?paymentReference=${encodeURIComponent(ref)}`);
}

async function appOrigin(): Promise<string> {
  const fixed = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) throw new Error("APP_URL is not set and the request has no host");
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function initTransaction(
  target: PaymentTarget,
  input: { amount: number; description: string; customerEmail: string | null; customerName: string | null; methods: string[] },
): Promise<PaymentStart> {
  const config = monnifyConfig();
  if (!config) return { kind: "failed", message: "payments_unavailable" };
  // Monnify won't start a payment without an email; a phone-only customer gets a placeholder that
  // goes nowhere (Monnify only uses it for its own receipt).
  const email = input.customerEmail || `customer+${target.id.slice(0, 8)}@nutrichef.invalid`;
  const reference = paymentReference(target, randomBytes(5).toString("hex"));
  try {
    const origin = await appOrigin();
    const back = new URL("/api/payments/monnify/return", origin);
    back.searchParams.set("kind", target.kind);
    back.searchParams.set("id", target.id);
    const body = await call<{ checkoutUrl: string; paymentReference: string }>(config, "/api/v1/merchant/transactions/init-transaction", {
      method: "POST",
      body: {
        amount: input.amount,
        customerName: input.customerName || "NutriChef customer",
        customerEmail: email,
        paymentReference: reference,
        paymentDescription: input.description,
        currencyCode: "NGN",
        contractCode: config.contractCode,
        redirectUrl: back.toString(),
        paymentMethods: input.methods,
      },
    });
    // Monnify asks merchants to check the echo, in case the request was tampered with on the way.
    if (body.paymentReference !== reference || !body.checkoutUrl?.startsWith("https://")) {
      console.error("monnify init-transaction: unexpected answer");
      return { kind: "failed", message: "payment_start_failed" };
    }
    return { kind: "redirect", url: body.checkoutUrl };
  } catch (e) {
    console.error("monnify init-transaction failed", e instanceof MonnifyError ? `${e.status} ${e.code}` : e);
    return { kind: "failed", message: "payment_start_failed" };
  }
}

export const monnifyProvider: PaymentProvider = {
  id: "monnify",
  isTest: false,
  start(order) {
    return initTransaction(
      { kind: "order", id: order.id },
      {
        amount: order.total,
        description: `NutriChef order ${order.orderNumber}`,
        customerEmail: order.customerEmail,
        customerName: order.customerName,
        // The customer picked one at checkout; Monnify's page offers only that one.
        methods: [order.paymentMethod === "bank_transfer" ? "ACCOUNT_TRANSFER" : "CARD"],
      },
    );
  },
  startAppointment(appointment) {
    return initTransaction(
      { kind: "appointment", id: appointment.id },
      {
        amount: appointment.total,
        description: `NutriChef consultation ${appointment.bookingReference}`,
        customerEmail: appointment.customerEmail,
        customerName: appointment.customerName,
        methods: ["CARD", "ACCOUNT_TRANSFER"],
      },
    );
  },
};

// Transfers ----------------------------------------------------------------------------------------

export type MonnifyTransfer = { reference: string; status: string; amount?: number; transactionDescription?: string };

let banks: { list: MonnifyBank[]; at: number; key: string } | null = null;

export async function getBanks(config: MonnifyConfig): Promise<MonnifyBank[]> {
  if (banks && banks.key === config.baseUrl && banks.at > Date.now() - 6 * 3600_000) return banks.list;
  const list = await call<{ name: string; code: string }[]>(config, "/api/v1/banks");
  const clean = (Array.isArray(list) ? list : []).filter((b) => typeof b?.name === "string" && typeof b?.code === "string");
  banks = { list: clean.map((b) => ({ name: b.name, code: b.code })), at: Date.now(), key: config.baseUrl };
  return banks.list;
}

export function validateAccount(config: MonnifyConfig, accountNumber: string, bankCode: string) {
  const q = new URLSearchParams({ accountNumber, bankCode });
  return call<{ accountNumber: string; accountName: string; bankCode: string }>(config, `/api/v2/disbursements/account/validate?${q}`);
}

export function sendTransfer(
  config: MonnifyConfig,
  input: { amount: number; reference: string; narration: string; bankCode: string; accountNumber: string; accountName: string },
) {
  if (!config.walletAccountNumber) throw new MonnifyError("MONNIFY_WALLET_ACCOUNT_NUMBER is not set", 500, null);
  return call<MonnifyTransfer>(config, "/api/v2/disbursements/single", {
    method: "POST",
    body: {
      amount: input.amount,
      reference: input.reference,
      narration: input.narration,
      destinationBankCode: input.bankCode,
      destinationAccountNumber: input.accountNumber,
      destinationAccountName: input.accountName,
      currency: "NGN",
      sourceAccountNumber: config.walletAccountNumber,
    },
  });
}

export function getTransfer(config: MonnifyConfig, reference: string) {
  return call<MonnifyTransfer>(config, `/api/v2/disbursements/single/summary?reference=${encodeURIComponent(reference)}`);
}
