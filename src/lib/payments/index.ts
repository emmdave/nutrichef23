import "server-only";
import type { PaymentProvider, PaymentsStatus } from "./types";
import { monnifyConfig, monnifyProvider } from "./monnify";
import { testProvider } from "./test-provider";

/**
 * Which payment provider checkout uses, from PAYMENT_PROVIDER:
 *   "test"     no money is taken; orders are confirmed as test orders (is_test, unpaid).
 *   "monnify"  real payments through Monnify; needs the MONNIFY_* settings (see README, "Monnify").
 *              If any is missing, checkout is switched off rather than falling back to test.
 *   unset      "test" in development, nothing in production, so a deployed app can never
 *              take orders through the stub by accident.
 */
function configured(): string {
  const value = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (value) return value;
  return process.env.NODE_ENV === "production" ? "" : "test";
}

export function getPaymentProvider(): PaymentProvider | null {
  switch (configured()) {
    case "test":
      return testProvider;
    case "monnify":
      return monnifyConfig() ? monnifyProvider : null;
    default:
      return null;
  }
}

export function paymentsStatus(): PaymentsStatus {
  const provider = getPaymentProvider();
  if (provider) return { available: true, provider: provider.id, isTest: provider.isTest };
  return { available: false, reason: "Online payments aren't switched on yet, so orders can't be placed." };
}
