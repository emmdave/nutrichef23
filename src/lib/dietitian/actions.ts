"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import {
  MEAL_SLOTS,
  dietitianErrorMessage,
  isKnownDietitianError,
  planDays,
  validateAvailability,
  validateNote,
  validatePlan,
  type AvailabilityErrors,
  type PlanErrors,
  type SessionAction,
} from "./core";

// Every action checks on the server that the caller holds the dietitian role, then acts as them,
// so row-level security and the database functions decide which patients they may touch.

export type ActionResult = { ok: true } | { ok: false; message: string };

async function dietitian() {
  const access = await checkAccess("dietitian");
  return access.ok ? access.session : null;
}

function fail(where: string, error: { message: string; code?: string }): ActionResult {
  if (!isKnownDietitianError(error.message)) console.error(where, error.code);
  return { ok: false, message: dietitianErrorMessage(error.message) };
}

/** Start, complete or mark a no-show. */
export async function updateSession(appointmentId: string, action: SessionAction): Promise<ActionResult> {
  if (!(await dietitian())) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  if (!isUuid(appointmentId) || !["start", "complete", "no_show"].includes(action)) return { ok: false, message: dietitianErrorMessage("appointment_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("dietitian_update_session", { p_appointment_id: appointmentId, p_action: action });
  refresh();
  return error ? fail("dietitian_update_session", error) : { ok: true };
}

/** "Accepting bookings" switch. */
export async function setAcceptingBookings(on: boolean): Promise<ActionResult> {
  const session = await dietitian();
  if (!session) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  const supabase = await createClient();
  const { error } = await supabase.from("dietitian_profiles").update({ accepting_bookings: Boolean(on) }).eq("user_id", session.userId);
  if (error) {
    console.error("setAcceptingBookings", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Availability -------------------------------------------------------------------------------------

export type AvailabilityFormState = { message: string | null; saved: boolean; errors: AvailabilityErrors };

export async function saveAvailability(_prev: AvailabilityFormState, form: FormData): Promise<AvailabilityFormState> {
  const session = await dietitian();
  if (!session) return { message: dietitianErrorMessage("not_signed_in"), saved: false, errors: {} };
  const { value, errors } = validateAvailability({
    days: form.getAll("days"),
    start: form.get("start"),
    end: form.get("end"),
    duration: form.get("duration"),
    notice: form.get("notice"),
    fee: form.get("fee"),
  });
  if (!value) return { message: null, saved: false, errors };
  const supabase = await createClient();
  const { error } = await supabase.from("dietitian_profiles").update(value).eq("user_id", session.userId);
  if (error) {
    console.error("saveAvailability", error.code);
    return { message: "Couldn't save your hours. Please try again.", saved: false, errors: {} };
  }
  refresh();
  return { message: null, saved: true, errors: {} };
}

// Notes --------------------------------------------------------------------------------------------

export async function addNote(patientId: string, appointmentId: string | null, note: string, shared: string): Promise<ActionResult> {
  if (!(await dietitian())) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  if (!isUuid(patientId) || (appointmentId !== null && !isUuid(appointmentId))) return { ok: false, message: dietitianErrorMessage("not_your_patient") };
  const { value, error: invalid } = validateNote(note, shared);
  if (!value) return { ok: false, message: invalid ?? "Write the note first." };
  const supabase = await createClient();
  const { error } = await supabase.from("patient_notes").insert({ patient_id: patientId, appointment_id: appointmentId, ...value });
  if (error) {
    console.error("addNote", error.code);
    return { ok: false, message: error.code === "42501" ? dietitianErrorMessage("not_your_patient") : "Couldn't save the note. Please try again." };
  }
  refresh();
  return { ok: true };
}

export async function deleteNote(noteId: string): Promise<ActionResult> {
  const session = await dietitian();
  if (!session) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  if (!isUuid(noteId)) return { ok: false, message: "We couldn't find that note." };
  const supabase = await createClient();
  const { error } = await supabase.from("patient_notes").delete().eq("id", noteId).eq("dietitian_user_id", session.userId);
  if (error) {
    console.error("deleteNote", error.code);
    return { ok: false, message: "Couldn't delete the note. Please try again." };
  }
  refresh();
  return { ok: true };
}

// Meal plans ---------------------------------------------------------------------------------------

export type PlanFormState = { message: string | null; errors: PlanErrors; values: Record<string, string> };

/** Save a draft plan (new or edited). "Save and send" also sends it in the chat. */
export async function savePlan(patientId: string, planId: string | null, _prev: PlanFormState, form: FormData): Promise<PlanFormState> {
  const session = await dietitian();
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") values[k] = v;
  if (!session) return { message: dietitianErrorMessage("not_signed_in"), errors: {}, values };
  if (!isUuid(patientId) || (planId !== null && !isUuid(planId))) return { message: dietitianErrorMessage("plan_missing"), errors: {}, values };

  const meals: Partial<Record<(typeof MEAL_SLOTS)[number], unknown>> = {};
  for (const slot of MEAL_SLOTS) meals[slot] = form.get(`meal:${slot}`);
  const { value, errors } = validatePlan({ title: form.get("title"), calories: form.get("calories"), instructions: form.get("instructions"), meals });
  if (!value) return { message: null, errors, values };

  const supabase = await createClient();
  const row = {
    title: value.title,
    calories_per_day: value.calories_per_day,
    dietary_instructions: value.dietary_instructions,
    days: planDays(value.meals),
  };
  let id = planId;
  if (planId) {
    const { error } = await supabase.from("meal_plans").update(row).eq("id", planId).eq("assigned_by_dietitian_id", session.userId).eq("user_id", patientId);
    if (error) {
      console.error("savePlan update", error.code);
      return { message: "Couldn't save the plan. Please try again.", errors: {}, values };
    }
  } else {
    const { data, error } = await supabase
      .from("meal_plans")
      .insert({ ...row, user_id: patientId, assigned_by_dietitian_id: session.userId, dietitian_name: session.fullName, source: "dietitian", status: "draft" })
      .select("id")
      .single();
    if (error || !data) {
      console.error("savePlan insert", error?.code);
      return { message: error?.code === "42501" ? dietitianErrorMessage("not_your_patient") : "Couldn't save the plan. Please try again.", errors: {}, values };
    }
    id = data.id;
  }

  if (form.get("intent") === "send") {
    const { data: thread } = await supabase
      .from("chat_threads")
      .select("id")
      .eq("partner_user_id", session.userId)
      .eq("customer_id", patientId)
      .eq("partner_type", "dietitian")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!thread) return { message: "Saved as a draft. There's no chat with this patient yet, so it wasn't sent.", errors: {}, values };
    const { error } = await supabase.rpc("send_chat_message", { p_thread_id: thread.id, p_body: "", p_meal_plan_id: id! });
    if (error) {
      if (!isKnownDietitianError(error.message)) console.error("send plan", error.code);
      return { message: `Saved as a draft, but not sent: ${dietitianErrorMessage(error.message)}`, errors: {}, values };
    }
    redirect(`/dietitian/patients/${patientId}?tab=chat`);
  }
  redirect(`/dietitian/patients/${patientId}?tab=plan`);
}

/** Send a saved plan in the chat. */
export async function sendPlan(threadId: string, planId: string): Promise<ActionResult> {
  if (!(await dietitian())) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  if (!isUuid(threadId) || !isUuid(planId)) return { ok: false, message: dietitianErrorMessage("plan_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_chat_message", { p_thread_id: threadId, p_body: "", p_meal_plan_id: planId });
  refresh();
  return error ? fail("send plan", error) : { ok: true };
}
