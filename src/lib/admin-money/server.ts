import "server-only";
import { createClient } from "@/lib/supabase/server";
import { settingsFromRow, type PartnerRole, type PayoutRow, type PayoutStats, type PayoutTab, type Settings } from "./core";

// Payouts and Fees & settings read as the signed-in admin. The database functions check the admin
// role again, so a page that forgot its gate still shows nothing.

export async function getPayouts(tab: PayoutTab): Promise<PayoutRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_payouts", { p_tab: tab });
  if (error) throw new Error(`Could not load payouts: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    payeeName: r.payee_name,
    role: r.role as PartnerRole,
    amount: Number(r.amount),
    bankName: r.bank_name,
    accountLast4: r.account_last4 ?? "",
    status: r.status as PayoutRow["status"],
    requestedAt: r.requested_at,
    reviewedAt: r.reviewed_at,
    reviewerName: r.reviewer_name,
    note: r.note,
    failureReason: r.failure_reason,
    paidAt: r.paid_at,
    reference: r.reference,
    isTest: r.is_test,
    ledgerOk: r.ledger_ok,
    own: r.own,
  }));
}

export async function getPayoutStats(): Promise<PayoutStats> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_payout_stats");
  if (error) throw new Error(`Could not load payout totals: ${error.message}`);
  const s = (data ?? {}) as Record<string, unknown>;
  return {
    waitingCount: Number(s.waiting_count ?? 0),
    waitingAmount: Number(s.waiting_amount ?? 0),
    onHoldCount: Number(s.on_hold_count ?? 0),
    paidThisWeek: Number(s.paid_week ?? 0),
    failedCount: Number(s.failed_count ?? 0),
    payoutsPaused: s.payouts_paused === true,
  };
}

export async function getSettings(): Promise<Settings> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_settings");
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  return settingsFromRow((data ?? {}) as Record<string, unknown>);
}

export type TeamMember = { userId: string; name: string; email: string | null; role: string; isMe: boolean };

export async function getAdminTeam(): Promise<TeamMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_team");
  if (error) throw new Error(`Could not load the admin team: ${error.message}`);
  return (data ?? []).map((r) => ({
    userId: r.user_id,
    name: r.full_name?.trim() || r.email || "Admin",
    email: r.email,
    role: r.admin_role,
    isMe: r.is_me,
  }));
}
