"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { startTransfer } from "@/lib/payments/payouts";
import { createClient } from "@/lib/supabase/server";
import {
  GRANTABLE_ADMIN_ROLES,
  PAYOUT_ACTIONS,
  SETTING_LABELS,
  isEmail,
  isKnownPayoutError,
  isKnownTeamError,
  payoutErrorMessage,
  teamErrorMessage,
  validateSettings,
  type GrantableAdminRole,
  type PayoutAction,
  type SettingsErrors,
} from "./core";

// Every action checks the admin section on the server, then acts as the admin so the database
// functions decide again and write the audit log with their name.

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

function fail(where: string, error: { message: string; code?: string }, known: (m: string) => boolean, text: (m: string) => string): ActionResult {
  if (!known(error.message)) console.error(where, error.code);
  return { ok: false, message: text(error.message) };
}

// Payouts ----------------------------------------------------------------------------------------------

export async function reviewWithdrawal(id: string, action: PayoutAction, note?: string): Promise<ActionResult> {
  const access = await checkAccess("admin", "payouts");
  if (!access.ok) return { ok: false, message: payoutErrorMessage("not_allowed") };
  if (!isUuid(id) || !PAYOUT_ACTIONS.includes(action)) return { ok: false, message: payoutErrorMessage("withdrawal_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_withdrawal", {
    p_id: id,
    p_action: action,
    p_note: typeof note === "string" ? note.slice(0, 300) : undefined,
  });
  if (error) {
    refresh();
    return fail("admin_review_withdrawal", error, isKnownPayoutError, payoutErrorMessage);
  }
  let message: string | undefined;
  if (action === "approve" || action === "retry") {
    const transfer = await startTransfer(id);
    if (!transfer.sent) message = transfer.reason;
  }
  refresh();
  return { ok: true, message };
}

/** "Approve selected": approves each in turn and reports how many went through. */
export async function approveWithdrawals(ids: string[]): Promise<ActionResult> {
  const access = await checkAccess("admin", "payouts");
  if (!access.ok) return { ok: false, message: payoutErrorMessage("not_allowed") };
  const list = Array.from(new Set(ids.filter(isUuid))).slice(0, 50);
  if (!list.length) return { ok: false, message: "Tick the withdrawals to approve first." };
  const supabase = await createClient();
  let approved = 0;
  const problems: string[] = [];
  for (const id of list) {
    const { error } = await supabase.rpc("admin_review_withdrawal", { p_id: id, p_action: "approve" });
    if (error) {
      if (!isKnownPayoutError(error.message)) console.error("approveWithdrawals", error.code);
      problems.push(payoutErrorMessage(error.message));
      continue;
    }
    approved += 1;
    await startTransfer(id);
  }
  refresh();
  if (!approved) return { ok: false, message: problems[0] ?? payoutErrorMessage(null) };
  const skipped = list.length - approved;
  return {
    ok: true,
    message: `${approved} approved.${skipped ? ` ${skipped} couldn't be approved: ${problems[0]}` : ""}`,
  };
}

// Fees & settings ----------------------------------------------------------------------------------------

export type SettingsFormState = { message: string | null; saved: boolean; errors: SettingsErrors };

export async function saveSettings(_prev: SettingsFormState, form: FormData): Promise<SettingsFormState> {
  const access = await checkAccess("admin", "settings");
  if (!access.ok) return { message: "Only an owner (super admin) can change fees and settings.", saved: false, errors: {} };
  const { payload, errors } = validateSettings({
    chefRate: form.get("chefRate"),
    fruitAndBlendRate: form.get("fruitAndBlendRate"),
    dietitianRate: form.get("dietitianRate"),
    riderShare: form.get("riderShare"),
    serviceFee: form.get("serviceFee"),
    deliveryBaseFee: form.get("deliveryBaseFee"),
    riderOfferSecs: form.get("riderOfferSecs"),
    alertAfterOffers: form.get("alertAfterOffers"),
    reminderDays: form.get("reminderDays"),
    hideOnExpiry: form.get("hideOnExpiry"),
    confirmRates: form.get("confirmRates"),
  });
  if (!payload) return { message: "Check the highlighted fields.", saved: false, errors };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_update_settings", { p: payload });
  if (error) {
    console.error("admin_update_settings", error.code);
    return {
      message: error.message === "bad_value" ? "One of the values is out of range." : "Couldn't save. Please try again.",
      saved: false,
      errors: {},
    };
  }
  refresh();
  const changed = Object.keys((data ?? {}) as Record<string, unknown>)
    .filter((k) => k !== "unconfirmed")
    .map((k) => SETTING_LABELS[k] ?? k);
  const confirmed = payload.confirm_rates === true && Object.keys((data ?? {}) as Record<string, unknown>).includes("unconfirmed");
  if (!changed.length && !confirmed) return { message: "Nothing changed.", saved: true, errors: {} };
  const parts = [changed.length ? `Saved: ${changed.join(", ")}.` : null, confirmed ? "Commission rates marked as agreed." : null];
  return { message: `${parts.filter(Boolean).join(" ")} Recorded in the audit log.`, saved: true, errors: {} };
}

// Admin team ----------------------------------------------------------------------------------------------

export type InviteFormState = { message: string | null; ok: boolean; emailError?: string };

export async function addAdmin(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  const access = await checkAccess("admin", "settings");
  if (!access.ok) return { message: teamErrorMessage("not_allowed"), ok: false };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "");
  if (!isEmail(email)) return { message: null, ok: false, emailError: "Enter the email they signed up with." };
  if (!(GRANTABLE_ADMIN_ROLES as readonly string[]).includes(role)) return { message: "Choose a role.", ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_grant_admin", { p_email: email, p_role: role as GrantableAdminRole });
  if (error) {
    if (!isKnownTeamError(error.message)) console.error("admin_grant_admin", error.code);
    if (error.message === "account_missing") return { message: null, ok: false, emailError: teamErrorMessage("account_missing") };
    return { message: teamErrorMessage(error.message), ok: false };
  }
  refresh();
  return { message: `${email} is now an admin. They'll see the admin app next time they switch roles.`, ok: true };
}

export async function removeAdmin(userId: string): Promise<ActionResult> {
  const access = await checkAccess("admin", "settings");
  if (!access.ok) return { ok: false, message: teamErrorMessage("not_allowed") };
  if (!isUuid(userId)) return { ok: false, message: teamErrorMessage("admin_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_remove_admin", { p_user_id: userId });
  refresh();
  return error ? fail("admin_remove_admin", error, isKnownTeamError, teamErrorMessage) : { ok: true };
}
