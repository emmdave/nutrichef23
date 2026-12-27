"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import type { AdminSection } from "@/lib/roles";
import { adminMessage, isDecision, isKnownAdminError, type Decision } from "./core";

// Every action checks on the server that the caller is an admin whose sub-role opens the section,
// then calls the admin_* database function as them. The functions check the sub-role again, stop
// anyone reviewing their own application, and write the audit log in the same transaction.

export type ActionResult = { ok: true; status?: string } | { ok: false; message: string };

async function allowed(section: AdminSection) {
  const access = await checkAccess("admin", section);
  return access.ok;
}

function failed(fn: string, error: { message: string; code?: string }): ActionResult {
  if (!isKnownAdminError(error.message)) console.error(`${fn} failed`, error.code);
  return { ok: false, message: adminMessage(error.message) };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");

/** Give a waiting delivery to a chosen online rider. */
export async function assignRider(requestId: string, riderId: string): Promise<ActionResult> {
  if (!(await allowed("orders"))) return { ok: false, message: adminMessage("not_allowed") };
  if (!isUuid(requestId) || !isUuid(riderId)) return { ok: false, message: adminMessage("delivery_missing") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_assign_rider", { p_request_id: requestId, p_rider_id: riderId });
  refresh();
  if (error) return failed("admin_assign_rider", error);
  return { ok: true, status: data ?? undefined };
}

/** Cancel an order. A paid order is marked for refund; the customer, kitchen and rider are told. */
export async function cancelOrder(orderId: string, reason: string): Promise<ActionResult> {
  if (!(await allowed("orders"))) return { ok: false, message: adminMessage("not_allowed") };
  if (!isUuid(orderId)) return { ok: false, message: adminMessage("order_missing") };
  const why = text(reason, 200);
  if (why.length < 3) return { ok: false, message: adminMessage("reason_needed") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_cancel_order", { p_order_id: orderId, p_reason: why });
  refresh();
  if (error) return failed("admin_cancel_order", error);
  return { ok: true, status: data ?? undefined };
}

/** Close a rider's problem report once it's dealt with. */
export async function resolveProblem(problemId: string): Promise<ActionResult> {
  if (!(await allowed("orders"))) return { ok: false, message: adminMessage("not_allowed") };
  if (!isUuid(problemId)) return { ok: false, message: adminMessage("problem_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_problem", { p_problem_id: problemId });
  refresh();
  if (error) return failed("admin_resolve_problem", error);
  return { ok: true };
}

/** Approve (with every checklist item ticked), reject or ask for changes (both with a note). */
export async function reviewApplication(applicationId: string, decision: Decision, note: string, checked: string[]): Promise<ActionResult> {
  if (!(await allowed("verification"))) return { ok: false, message: adminMessage("not_allowed") };
  if (!isUuid(applicationId)) return { ok: false, message: adminMessage("application_missing") };
  if (!isDecision(decision)) return { ok: false, message: adminMessage("bad_decision") };
  const why = text(note, 500);
  if (decision !== "approve" && !why) return { ok: false, message: adminMessage("note_needed") };
  const ticks = Array.isArray(checked) ? checked.filter((k) => typeof k === "string" && /^[a-z_]{2,40}$/.test(k)).slice(0, 10) : [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_review_application", {
    p_application_id: applicationId,
    p_decision: decision,
    p_note: why || undefined,
    p_checked: ticks,
  });
  refresh();
  if (error) return failed("admin_review_application", error);
  return { ok: true, status: data ?? undefined };
}

/** Approve or reject a renewed document (a rejection needs a note to the owner). */
export async function reviewDocument(documentId: string, approve: boolean, note: string): Promise<ActionResult> {
  if (!(await allowed("verification"))) return { ok: false, message: adminMessage("not_allowed") };
  if (!isUuid(documentId)) return { ok: false, message: adminMessage("document_missing") };
  const why = text(note, 500);
  if (!approve && !why) return { ok: false, message: adminMessage("note_needed") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_review_document", { p_document_id: documentId, p_approve: Boolean(approve), p_note: why || undefined });
  refresh();
  if (error) return failed("admin_review_document", error);
  return { ok: true, status: data ?? undefined };
}
