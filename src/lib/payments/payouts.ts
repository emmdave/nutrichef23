import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBanks, MonnifyError, monnifyConfig, monnifyIsActive, sendTransfer, validateAccount } from "./monnify";
import { accountNamesAgree, matchBank, transferOutcome, transferReference } from "./monnify-core";

/**
 * Sending an approved withdrawal to the partner's bank through Monnify's single-transfer API.
 * Called by the admin Payouts actions right after admin_review_withdrawal moved it to "processing".
 *
 * The transfer reference is fixed per approval (see transferReference), so pressing Approve twice
 * can't pay twice. Before sending, the partner's bank name is matched to Monnify's bank list and the
 * account number is checked with the bank: the name the bank returns must agree with the name the
 * partner gave. If anything fails before money moves, the withdrawal is marked failed with the reason
 * and finance can retry it once the details are fixed. Monnify's transfer webhook (or the immediate
 * answer) settles it with public.complete_withdrawal.
 *
 * Until Monnify is switched on (PAYMENT_PROVIDER=monnify plus the MONNIFY_* settings) an approved
 * withdrawal stays "Sending" and no money moves. Test earnings are never withdrawable.
 */
export type TransferStart = { sent: true } | { sent: false; reason: string };

const OFF = "Bank transfers go out once Monnify is connected. It's approved and waiting in Paid.";

async function markFailed(id: string, reason: string) {
  const { error } = await createAdminClient().rpc("complete_withdrawal", {
    p_id: id,
    p_reference: "", // not used for a failure
    p_ok: false,
    p_reason: reason,
    p_is_test: false,
  });
  if (error && error.message !== "wrong_state") console.error("complete_withdrawal (failed transfer)", error.code);
}

export async function startTransfer(withdrawalId: string): Promise<TransferStart> {
  const config = monnifyConfig();
  if (!monnifyIsActive() || !config) return { sent: false, reason: OFF };
  if (!config.walletAccountNumber) {
    return { sent: false, reason: "Monnify's wallet account number isn't set (MONNIFY_WALLET_ACCOUNT_NUMBER). It's approved and waiting in Paid." };
  }

  const admin = createAdminClient();
  const { data: w, error } = await admin
    .from("withdrawals")
    .select("id, status, amount, reviewed_at, bank_name, account_number, account_name, subject_type, is_test")
    .eq("id", withdrawalId)
    .maybeSingle();
  if (error || !w) {
    console.error("startTransfer: withdrawal read failed", error?.code);
    return { sent: false, reason: "We couldn't read this withdrawal. It's approved; try Retry from Failed if it doesn't move." };
  }
  if (w.status !== "processing" || w.is_test || !w.reviewed_at) return { sent: false, reason: "This withdrawal isn't waiting to be sent." };
  const reference = transferReference(w.id, w.reviewed_at);

  try {
    const accountNumber = (w.account_number ?? "").replace(/\D/g, "");
    if (accountNumber.length !== 10) {
      await markFailed(w.id, "The account number isn't 10 digits. Ask the partner to correct it, then retry.");
      return { sent: false, reason: "The partner's account number isn't 10 digits, so it was marked failed." };
    }
    const bank = matchBank(w.bank_name, await getBanks(config));
    if (!bank.ok) {
      const why = bank.reason === "ambiguous" ? "matches more than one bank" : "doesn't match any bank";
      await markFailed(w.id, `The bank name "${(w.bank_name ?? "").slice(0, 60)}" ${why} on Monnify. Ask the partner for the full bank name, then retry.`);
      return { sent: false, reason: `We couldn't tell which bank "${w.bank_name ?? ""}" is, so it was marked failed.` };
    }
    let accountName: string;
    try {
      accountName = (await validateAccount(config, accountNumber, bank.bank.code)).accountName;
    } catch (e) {
      if (e instanceof MonnifyError && e.status >= 400 && e.status < 500) {
        await markFailed(w.id, `${bank.bank.name} didn't recognise this account number. Check it with the partner, then retry.`);
        return { sent: false, reason: "The bank didn't recognise the account, so it was marked failed." };
      }
      throw e;
    }
    if (!accountNamesAgree(w.account_name, accountName)) {
      await markFailed(w.id, `The bank says this account belongs to "${accountName.slice(0, 80)}", which doesn't match the partner's name on file. Check with the partner, then retry.`);
      return { sent: false, reason: "The account name at the bank doesn't match the partner, so nothing was sent." };
    }

    const transfer = await sendTransfer(config, {
      amount: Number(w.amount),
      reference,
      narration: "NutriChef payout",
      bankCode: bank.bank.code,
      accountNumber,
      accountName,
    });
    const outcome = transferOutcome(transfer.status);
    if (outcome === "paid") {
      const { error: doneError } = await admin.rpc("complete_withdrawal", {
        p_id: w.id,
        p_reference: reference,
        p_ok: true,
        p_reason: "",
        p_is_test: false,
      });
      if (doneError && doneError.message !== "wrong_state") console.error("complete_withdrawal (paid)", doneError.code);
      return { sent: true };
    }
    if (outcome === "failed") {
      await markFailed(w.id, (transfer.transactionDescription || `Monnify: ${transfer.status}`).slice(0, 300));
      return { sent: false, reason: "Monnify refused the transfer, so it was marked failed. See the reason in Failed." };
    }
    if (outcome === "waiting_otp") {
      return {
        sent: false,
        reason: "Monnify is waiting for the one-time code it emailed to the Monnify account owner. Ask Monnify to turn off OTP for API transfers (see README).",
      };
    }
    return { sent: true }; // still processing at Monnify; its webhook finishes it
  } catch (e) {
    if (e instanceof MonnifyError && e.code === "D05") return { sent: true }; // this reference was already sent
    console.error("startTransfer: Monnify call failed", e instanceof MonnifyError ? `${e.status} ${e.code}` : e);
    // Not marked failed: Monnify may or may not have taken it. Its webhook, or the next Approve/Retry, settles it.
    return { sent: false, reason: "We couldn't reach Monnify. It's approved; if it hasn't moved in an hour, check Monnify's dashboard." };
  }
}
