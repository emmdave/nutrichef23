import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getTransaction,
  getTransactionByPaymentReference,
  getTransfer,
  MonnifyError,
  type MonnifyConfig,
  type MonnifyTransaction,
} from "./monnify";
import { isPaid, parsePaymentReference, parseTransferReference, toAmount, transferOutcome, transferReference } from "./monnify-core";

/**
 * Applying Monnify's answers to the database. Both the webhook and the return page land here, and
 * both ask Monnify about the transaction themselves first: nothing in a webhook body or a URL is
 * believed on its own. Every step is safe to repeat (the database functions ignore a payment or
 * transfer they've already applied).
 *
 * Results: "applied" (money recorded), "ignored" (nothing to do yet, or not ours), "problem" (money
 * arrived that couldn't be applied; operations were told). A thrown error means "try again later".
 */
export type SettleResult = "applied" | "ignored" | "problem";

// Errors from confirm_order_payment / confirm_appointment_payment that retrying won't fix.
const FINAL_PAYMENT_ERRORS = new Set([
  "order_missing",
  "order_not_pending",
  "appointment_missing",
  "appointment_not_pending",
  "amount_mismatch",
  "out_of_stock",
  "slot_taken",
]);

async function reportProblem(kind: "order" | "appointment" | "withdrawal", id: string, reference: string, amount: number | null, reason: string) {
  const { error } = await createAdminClient().rpc("report_payment_problem", {
    p_kind: kind,
    p_target_id: id,
    p_reference: reference,
    p_amount: amount ?? undefined,
    p_reason: reason,
  });
  // Logged by reference only: no names or account numbers in logs.
  console.error("monnify payment problem", kind, reference, reason, error ? `(not recorded: ${error.code})` : "");
  if (error) throw new Error("report_payment_problem failed");
}

/** Apply a collection (card or transfer payment) that Monnify has described. */
export async function settleTransaction(tx: MonnifyTransaction): Promise<SettleResult> {
  const target = parsePaymentReference(tx.paymentReference);
  if (!target) return "ignored"; // not a NutriChef checkout (e.g. a payment made in the Monnify dashboard)
  if (!isPaid(tx.paymentStatus)) return "ignored";
  const amount = toAmount(tx.amountPaid);
  if (amount === null || (tx.currency && tx.currency !== "NGN") || !tx.transactionReference) {
    await reportProblem(target.kind, target.id, tx.transactionReference || tx.paymentReference, amount, "unreadable_payment");
    return "problem";
  }

  const admin = createAdminClient();
  const { error } =
    target.kind === "order"
      ? await admin.rpc("confirm_order_payment", {
          p_order_id: target.id,
          p_reference: tx.transactionReference,
          p_amount: amount,
          p_is_test: false,
        })
      : await admin.rpc("confirm_appointment_payment", {
          p_appointment_id: target.id,
          p_reference: tx.transactionReference,
          p_amount: amount,
          p_is_test: false,
        });
  if (!error) return "applied";
  if (FINAL_PAYMENT_ERRORS.has(error.message)) {
    await reportProblem(target.kind, target.id, tx.transactionReference, amount, error.message);
    return "problem";
  }
  throw new Error(`confirm payment failed (${error.code})`);
}

export async function settleTransactionReference(config: MonnifyConfig, transactionReference: string): Promise<SettleResult> {
  return settleTransaction(await getTransaction(config, transactionReference));
}

/** From the return page: Monnify adds ?paymentReference= when it sends the customer back. */
export async function settlePaymentReference(config: MonnifyConfig, paymentReference: string): Promise<SettleResult> {
  if (!parsePaymentReference(paymentReference)) return "ignored";
  try {
    return await settleTransaction(await getTransactionByPaymentReference(config, paymentReference));
  } catch (e) {
    if (e instanceof MonnifyError && e.status === 404) return "ignored"; // the customer left before paying
    throw e;
  }
}

/** Apply what Monnify says about one of our withdrawal transfers. */
export async function settleTransfer(config: MonnifyConfig, reference: string): Promise<SettleResult> {
  const withdrawalId = parseTransferReference(reference);
  if (!withdrawalId) return "ignored";
  const transfer = await getTransfer(config, reference);
  const outcome = transferOutcome(transfer.status);
  if (outcome === "pending" || outcome === "waiting_otp") return "ignored";

  const admin = createAdminClient();
  const { data: w, error: readError } = await admin
    .from("withdrawals")
    .select("id, status, reviewed_at, amount")
    .eq("id", withdrawalId)
    .maybeSingle();
  if (readError) throw new Error(`withdrawal read failed (${readError.code})`);
  if (!w) return "ignored";

  // A late answer about an earlier attempt (before a retry). Only a success needs a person.
  const current = w.reviewed_at ? transferReference(w.id, w.reviewed_at) : null;
  if (current !== reference) {
    if (outcome === "paid") {
      await reportProblem("withdrawal", w.id, reference, toAmount(transfer.amount), "old_attempt_paid");
      return "problem";
    }
    return "ignored";
  }

  const ok = outcome === "paid";
  const { error } = await admin.rpc("complete_withdrawal", {
    p_id: w.id,
    p_reference: reference,
    p_ok: ok,
    p_reason: ok ? "" : (transfer.transactionDescription || `Monnify: ${transfer.status}`).slice(0, 300),
    p_is_test: false,
  });
  if (!error) return "applied";
  if (error.message === "wrong_state") {
    if (!ok && w.status === "completed") {
      await reportProblem("withdrawal", w.id, reference, toAmount(transfer.amount), "reversed_after_paid");
      return "problem";
    }
    return "ignored"; // already failed or settled by an earlier call
  }
  throw new Error(`complete_withdrawal failed (${error.code})`);
}
