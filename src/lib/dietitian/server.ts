import "server-only";
import { createClient } from "@/lib/supabase/server";
import { startOfLagosWeek } from "@/lib/chef/core";
import { applicationPayout, type Earnings } from "@/lib/chef/server";
import type { AppointmentStatus } from "@/lib/consultations/core";
import { numberVisits, readPlanMeals, type PlanMeal, type Session } from "./core";

// The dietitian dashboard reads as the signed-in dietitian, so row-level security keeps it to their
// own sessions, chats, notes and plans. Health details come only through
// patient_health_for_dietitian, and only while the patient shares them.

export type Practice = {
  id: string;
  name: string;
  specialty: string | null;
  verification: "pending" | "verified" | "rejected" | "expired" | "suspended";
  licenceExpiry: string | null;
  acceptingBookings: boolean;
  availableDays: string[];
  hoursStart: string | null;
  hoursEnd: string | null;
  durationMins: number;
  noticeHours: number;
  fee: number | null;
};

export async function getPractice(userId: string): Promise<Practice | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dietitian_profiles")
    .select("id, full_name, specialty, verification_status, licence_expiry, accepting_bookings, available_days, working_hours_start, working_hours_end, consultation_duration, booking_notice_hours, fee_chat, fee_initial")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load your practice: ${error.message}`);
  if (!data) return null;
  const fee = data.fee_chat ?? data.fee_initial;
  return {
    id: data.id,
    name: data.full_name,
    specialty: data.specialty,
    verification: data.verification_status,
    licenceExpiry: data.licence_expiry,
    acceptingBookings: data.accepting_bookings,
    availableDays: data.available_days ?? [],
    hoursStart: data.working_hours_start,
    hoursEnd: data.working_hours_end,
    durationMins: data.consultation_duration,
    noticeHours: data.booking_notice_hours,
    fee: fee === null ? null : Number(fee),
  };
}

const SESSION_COLUMNS = "id, booking_reference, patient_id, patient_name, scheduled_at, duration_minutes, status, consultation_fee, is_test";

type SessionRow = {
  id: string;
  booking_reference: string;
  patient_id: string;
  patient_name: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: AppointmentStatus;
  consultation_fee: number;
  is_test: boolean;
};

function toSession(r: SessionRow): Omit<Session, "visitNumber"> {
  return {
    id: r.id,
    reference: r.booking_reference,
    patientId: r.patient_id,
    patientName: r.patient_name?.trim() || "Patient",
    scheduledAt: r.scheduled_at,
    durationMins: r.duration_minutes,
    status: r.status,
    fee: Number(r.consultation_fee),
    isTest: r.is_test,
  };
}

/**
 * Every session this dietitian has had or has booked (not unpaid holds or cancellations), numbered
 * per patient. Small enough per dietitian to read in one go; capped at the latest 1,000.
 */
export async function listSessions(userId: string): Promise<Session[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select(SESSION_COLUMNS)
    .eq("dietitian_user_id", userId)
    .in("status", ["booked", "confirmed", "in_progress", "completed", "no_show"])
    .order("scheduled_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(`Could not load your sessions: ${error.message}`);
  return numberVisits(((data ?? []) as SessionRow[]).map(toSession)).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

/** This week's earnings (Monday to now), test bookings included before launch. */
export async function getWeekEarned(userId: string, now: Date): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ledger_entries")
    .select("eligible_amount")
    .eq("subject_user_id", userId)
    .eq("subject_type", "dietitian")
    .neq("status", "reversed")
    .gte("created_at", startOfLagosWeek(now).toISOString())
    .limit(1000);
  if (error) throw new Error(`Could not load earnings: ${error.message}`);
  return (data ?? []).reduce((s, e) => s + Number(e.eligible_amount), 0);
}

// Patient ------------------------------------------------------------------------------------------

export type ChatMessage = {
  id: string;
  mine: boolean;
  body: string;
  status: "sent" | "blocked";
  createdAt: string;
  plan: { id: string; title: string; calories: number | null; meals: number } | null;
};

export type ChatThreadData = { id: string; active: boolean; messages: ChatMessage[] };

export type Note = { id: string; note: string; recommendations: string | null; createdAt: string; appointmentId: string | null };

export type MealPlan = {
  id: string;
  title: string;
  calories: number | null;
  instructions: string | null;
  meals: PlanMeal[];
  status: "draft" | "shared";
  active: boolean;
  updatedAt: string;
};

export type HealthInfo = {
  shared: boolean;
  goals: string[];
  avoidedFoods: string[];
  age: number | null;
  sex: string | null;
  heightCm: number | null;
  weightKg: number | null;
  activity: string | null;
  updatedAt: string | null;
};

export type PatientData = {
  id: string;
  name: string;
  sessions: Session[];
  thread: ChatThreadData | null;
  notes: Note[];
  plans: MealPlan[];
  health: HealthInfo;
};

/** Messages of one chat, oldest first, as `viewerId` sees them (RLS hides others' kept-back ones). */
export async function readThread(threadId: string, viewerId: string): Promise<ChatMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, sender_id, body, status, created_at, meal_plan_id, meal_plans(id, title, calories_per_day, days)")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load the chat: ${error.message}`);
  return (data ?? [])
    .map((m) => {
      const plan = m.meal_plans as { id: string; title: string; calories_per_day: number | null; days: unknown } | null;
      return {
        id: m.id,
        mine: m.sender_id === viewerId,
        body: m.body,
        status: m.status === "blocked" ? ("blocked" as const) : ("sent" as const),
        createdAt: m.created_at,
        plan: plan ? { id: plan.id, title: plan.title, calories: plan.calories_per_day, meals: readPlanMeals(plan.days).length } : null,
      };
    })
    .reverse();
}

function toPlan(p: { id: string; title: string; calories_per_day: number | null; dietary_instructions: string | null; days: unknown; status: string; active: boolean; updated_at: string }): MealPlan {
  return {
    id: p.id,
    title: p.title,
    calories: p.calories_per_day,
    instructions: p.dietary_instructions,
    meals: readPlanMeals(p.days),
    status: p.status === "shared" ? "shared" : "draft",
    active: p.active,
    updatedAt: p.updated_at,
  };
}

const PLAN_COLUMNS = "id, title, calories_per_day, dietary_instructions, days, status, active, updated_at";

/** Everything the patient screen shows, or null when this person was never the dietitian's patient. */
export async function getPatient(userId: string, patientId: string): Promise<PatientData | null> {
  const supabase = await createClient();
  const all = await listSessions(userId);
  const sessions = all.filter((s) => s.patientId === patientId);
  if (!sessions.length) return null;

  const [thread, notes, plans, health] = await Promise.all([
    supabase
      .from("chat_threads")
      .select("id, status")
      .eq("partner_user_id", userId)
      .eq("customer_id", patientId)
      .eq("partner_type", "dietitian")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("patient_notes")
      .select("id, note, recommendations, created_at, appointment_id")
      .eq("dietitian_user_id", userId)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("meal_plans")
      .select(PLAN_COLUMNS)
      .eq("assigned_by_dietitian_id", userId)
      .eq("user_id", patientId)
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase.rpc("patient_health_for_dietitian", { p_patient: patientId }),
  ]);
  for (const r of [thread, notes, plans]) if (r.error) throw new Error(`Could not load the patient: ${r.error.message}`);

  // A test booking stops counting once test payments are switched off: show what we can.
  const h = health.error ? null : (health.data ?? [])[0];
  const messages = thread.data ? await readThread(thread.data.id, userId) : [];

  return {
    id: patientId,
    name: sessions[sessions.length - 1].patientName,
    sessions,
    thread: thread.data ? { id: thread.data.id, active: thread.data.status === "active", messages } : null,
    notes: (notes.data ?? []).map((n) => ({ id: n.id, note: n.note, recommendations: n.recommendations, createdAt: n.created_at, appointmentId: n.appointment_id })),
    plans: (plans.data ?? []).map(toPlan),
    health: {
      shared: Boolean(h?.shared),
      goals: h?.goals ?? [],
      avoidedFoods: h?.avoided_foods ?? [],
      age: h?.age ?? null,
      sex: h?.sex ?? null,
      heightCm: h?.height_cm === null || h?.height_cm === undefined ? null : Number(h.height_cm),
      weightKg: h?.weight_kg === null || h?.weight_kg === undefined ? null : Number(h.weight_kg),
      activity: h?.activity_level ?? null,
      updatedAt: h?.updated_at ?? null,
    },
  };
}

/** One plan this dietitian wrote for this patient. */
export async function getPlan(userId: string, patientId: string, planId: string): Promise<MealPlan | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plans")
    .select(PLAN_COLUMNS)
    .eq("id", planId)
    .eq("assigned_by_dietitian_id", userId)
    .eq("user_id", patientId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan: ${error.message}`);
  return data ? toPlan(data) : null;
}

// Earnings -------------------------------------------------------------------------------------------

export async function getDietitianEarnings(userId: string): Promise<Earnings> {
  const supabase = await createClient();
  const [recent, withdrawals, upcoming, rate, payout] = await Promise.all([
    supabase
      .from("ledger_entries")
      .select("id, note, eligible_amount, paid_amount, fee_rate, status, is_test, created_at")
      .eq("subject_user_id", userId)
      .eq("subject_type", "dietitian")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("withdrawals").select("id, amount, status, created_at").eq("subject_user_id", userId).order("created_at", { ascending: false }).limit(30),
    supabase
      .from("appointments")
      .select("consultation_fee")
      .eq("dietitian_user_id", userId)
      .in("status", ["booked", "confirmed", "in_progress"])
      .eq("payment_status", "paid")
      .limit(500),
    supabase.from("commission_rates").select("rate_percent").eq("subject_type", "dietitian").maybeSingle(),
    supabase.from("payout_settings").select("bank_name, account_number").eq("user_id", userId).maybeSingle(),
  ]);
  for (const r of [recent, withdrawals, upcoming, rate, payout]) if (r.error) throw new Error(`Could not load earnings: ${r.error.message}`);

  let account = payout.data?.account_number ? { bankName: payout.data.bank_name, accountNumber: payout.data.account_number } : null;
  if (!account) account = await applicationPayout(userId, "dietitian");

  return {
    entries: (recent.data ?? []).map((e) => ({
      id: e.id,
      orderNumber: e.note?.startsWith("Consultation ") ? e.note.slice(13) : null,
      net: Number(e.eligible_amount),
      paid: Number(e.paid_amount),
      feeRate: e.fee_rate === null ? null : Number(e.fee_rate),
      status: e.status,
      isTest: e.is_test,
      createdAt: e.created_at,
    })),
    withdrawals: (withdrawals.data ?? []).map((w) => ({ id: w.id, amount: Number(w.amount), status: w.status, createdAt: w.created_at })),
    pendingSubtotals: (upcoming.data ?? []).map((a) => Number(a.consultation_fee)),
    rate: rate.data ? Number(rate.data.rate_percent) : 0,
    payoutAccount: account,
  };
}
