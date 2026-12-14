"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { isKnownRiderError, isProblemKind, riderMessage } from "./core";

// Every action checks on the server that the caller holds the rider role, then acts as them, so the
// database functions decide which offers and deliveries they may touch.

export type ActionResult = { ok: true } | { ok: false; message: string };
export type Position = { lat: number; lng: number } | null;

async function rider() {
  const access = await checkAccess("rider");
  return access.ok ? access.session : null;
}

function cleanPosition(pos: unknown): Position {
  if (!pos || typeof pos !== "object") return null;
  const { lat, lng } = pos as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

function failed(fn: string, error: { message: string; code?: string }): ActionResult {
  if (!isKnownRiderError(error.message)) console.error(`${fn} failed`, error.code);
  return { ok: false, message: riderMessage(error.message) };
}

/** Online/offline switch. Sends the phone's position when the rider allowed it. */
export async function setOnline(online: boolean, position: Position): Promise<ActionResult> {
  if (!(await rider())) return { ok: false, message: riderMessage("not_signed_in") };
  const pos = cleanPosition(position);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_set_online", { p_online: Boolean(online), p_lat: pos?.lat, p_lng: pos?.lng });
  if (error) return failed("rider_set_online", error);
  refresh();
  return { ok: true };
}

/**
 * Sent every few seconds while the rider app is open and online: "still here" plus the position,
 * which the customer's tracking screen uses during a trip. Also moves dispatch along.
 */
export async function pulse(position: Position): Promise<ActionResult> {
  if (!(await rider())) return { ok: false, message: riderMessage("not_signed_in") };
  const pos = cleanPosition(position);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_ping", { p_lat: pos?.lat, p_lng: pos?.lng });
  if (error) return failed("rider_ping", error);
  return { ok: true };
}

/** Accept (opens the trip) or decline a delivery offer. */
export async function respondToOffer(requestId: string, accept: boolean): Promise<ActionResult> {
  if (!(await rider())) return { ok: false, message: riderMessage("not_signed_in") };
  if (!isUuid(requestId)) return { ok: false, message: riderMessage("offer_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_respond_to_offer", { p_request_id: requestId, p_accept: Boolean(accept) });
  if (error) {
    refresh();
    return failed("rider_respond_to_offer", error);
  }
  if (accept) redirect(`/rider/trip/${requestId}`);
  refresh();
  return { ok: true };
}

/** "I've picked up the food" at the kitchen. */
export async function confirmPickup(requestId: string): Promise<ActionResult> {
  if (!(await rider())) return { ok: false, message: riderMessage("not_signed_in") };
  if (!isUuid(requestId)) return { ok: false, message: riderMessage("trip_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_confirm_pickup", { p_request_id: requestId });
  refresh();
  if (error) return failed("rider_confirm_pickup", error);
  return { ok: true };
}

export type ProblemFormState = { message: string | null };

/** "Report a problem" on a trip; before pickup the rider can also hand the delivery back. */
export async function reportProblem(requestId: string, _prev: ProblemFormState, form: FormData): Promise<ProblemFormState> {
  if (!(await rider())) return { message: riderMessage("not_signed_in") };
  if (!isUuid(requestId)) return { message: riderMessage("trip_missing") };
  const kind = form.get("kind");
  if (!isProblemKind(kind)) return { message: riderMessage("bad_problem") };
  const note = String(form.get("note") ?? "").slice(0, 500);
  const handBack = form.get("hand_back") === "on";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rider_report_problem", {
    p_request_id: requestId,
    p_kind: kind,
    p_note: note || undefined,
    p_hand_back: handBack,
  });
  if (error) {
    if (!isKnownRiderError(error.message)) console.error("rider_report_problem failed", error.code);
    return { message: riderMessage(error.message) };
  }
  redirect(data === "handed_back" ? "/rider?handed_back=1" : `/rider/trip/${requestId}?reported=1`);
}
