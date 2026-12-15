// Dietitian dashboard: pure rules shared by the screens, the actions and the tests. No server or
// browser imports. Session rules mirror public.dietitian_update_session; keep them in step.

import type { AppointmentStatus } from "@/lib/consultations/core";
import { formatTime, lagosDayKey } from "@/lib/consultations/core";

const LAGOS = "Africa/Lagos";
const MIN = 60_000;
const DAY_MS = 24 * 60 * MIN;
const LAGOS_OFFSET_MS = 60 * MIN; // UTC+1 all year

// Sessions ----------------------------------------------------------------------------------------

export type Session = {
  id: string;
  reference: string;
  patientId: string;
  patientName: string;
  scheduledAt: string;
  durationMins: number;
  status: AppointmentStatus;
  fee: number;
  isTest: boolean;
  /** 1 for a first visit, 2 for the second, ... counted over this dietitian's sessions with the patient. */
  visitNumber: number;
};

/** Statuses that hold a time in the calendar. */
export const HELD: readonly AppointmentStatus[] = ["booked", "confirmed", "in_progress", "completed", "no_show"];

export type SessionPhase = "upcoming" | "soon" | "live" | "overrun" | "done" | "missed" | "cancelled";

/**
 * Where a session stands for the dietitian:
 * soon = within 15 minutes of the start; live = started (or in its time); overrun = its time has
 * passed but it was never closed.
 */
export function sessionPhase(s: Pick<Session, "status" | "scheduledAt" | "durationMins">, now: Date): SessionPhase {
  if (s.status === "completed") return "done";
  if (s.status === "no_show") return "missed";
  if (s.status !== "booked" && s.status !== "confirmed" && s.status !== "in_progress") return "cancelled";
  const start = Date.parse(s.scheduledAt);
  const end = start + s.durationMins * MIN;
  const t = now.getTime();
  if (t >= end) return "overrun";
  if (s.status === "in_progress" || t >= start) return "live";
  if (t >= start - 15 * MIN) return "soon";
  return "upcoming";
}

export type SessionAction = "start" | "complete" | "no_show";

/** Buttons the dietitian may use now. Same timing as the database. */
export function sessionActions(s: Pick<Session, "status" | "scheduledAt">, now: Date): SessionAction[] {
  const start = Date.parse(s.scheduledAt);
  const t = now.getTime();
  const out: SessionAction[] = [];
  const open = s.status === "booked" || s.status === "confirmed";
  if (open && t >= start - 15 * MIN) out.push("start");
  if ((open || s.status === "in_progress") && t >= start) out.push("complete");
  if (open && t >= start + 15 * MIN) out.push("no_show");
  return out;
}

/** "Session live · 22 min left", "Starts in 25 min", "Tomorrow, 9:00 AM". */
export function sessionLine(s: Pick<Session, "status" | "scheduledAt" | "durationMins">, now: Date): string {
  const phase = sessionPhase(s, now);
  const start = Date.parse(s.scheduledAt);
  const end = start + s.durationMins * MIN;
  switch (phase) {
    case "live":
      return `Session live · ${Math.max(1, Math.ceil((end - now.getTime()) / MIN))} min left`;
    case "soon":
    case "upcoming": {
      const mins = Math.ceil((start - now.getTime()) / MIN);
      return mins <= 90 ? `Starts in ${mins} min` : whenLabel(new Date(start), now);
    }
    case "overrun":
      return "Time is up · close the session";
    case "done":
      return `Done · ${whenLabel(new Date(start), now)}`;
    case "missed":
      return `Missed · ${whenLabel(new Date(start), now)}`;
    default:
      return "Cancelled";
  }
}

/** The session to show on the green "Next session" card: live first, then the next to start. */
export function nextSession(sessions: Session[], now: Date): Session | null {
  const open = sessions
    .filter((s) => ["live", "soon", "upcoming", "overrun"].includes(sessionPhase(s, now)))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const live = open.find((s) => sessionPhase(s, now) === "live" || sessionPhase(s, now) === "overrun");
  return live ?? open.find((s) => sessionPhase(s, now) !== "overrun") ?? null;
}

/** "3rd session", "first visit". */
export function visitLabel(n: number): string {
  if (n <= 1) return "first visit";
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix} session`;
}

/** Number each session per patient in time order (cancelled ones don't count). */
export function numberVisits<T extends Omit<Session, "visitNumber">>(rows: T[]): (T & { visitNumber: number })[] {
  const counts = new Map<string, number>();
  const sorted = [...rows].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const numbers = new Map<string, number>();
  for (const r of sorted) {
    if (!HELD.includes(r.status)) continue;
    const n = (counts.get(r.patientId) ?? 0) + 1;
    counts.set(r.patientId, n);
    numbers.set(r.id, n);
  }
  return rows.map((r) => ({ ...r, visitNumber: numbers.get(r.id) ?? 0 }));
}

// Dates -------------------------------------------------------------------------------------------

const longDayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, weekday: "long", day: "numeric", month: "long" });
const dayMonthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, day: "numeric", month: "long" });
const monthYearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, month: "long", year: "numeric" });
const shortDayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, weekday: "short", day: "numeric", month: "short" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, hour: "numeric", hourCycle: "h23" });

/** "Monday, 7 December" */
export function longDay(d: Date): string {
  return longDayFmt.format(d);
}

/** Good morning / afternoon / evening, by the Lagos clock. */
export function greeting(now: Date): string {
  const h = Number(hourFmt.format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "Today, 11:30 AM", "Tomorrow, 9:00 AM", "Mon 7 Dec, 1:00 PM". */
export function whenLabel(d: Date, now: Date): string {
  const key = lagosDayKey(d);
  if (key === lagosDayKey(now)) return `Today, ${formatTime(d)}`;
  if (key === lagosDayKey(new Date(now.getTime() + DAY_MS))) return `Tomorrow, ${formatTime(d)}`;
  if (key === lagosDayKey(new Date(now.getTime() - DAY_MS))) return `Yesterday, ${formatTime(d)}`;
  return `${shortDayFmt.format(d)}, ${formatTime(d)}`;
}

/** "11:30" style for the schedule column: "11:30", "1:00" (no AM/PM, as on the canvas). */
export function clock(d: Date): string {
  return formatTime(d).replace(/\s?[AP]M$/i, "");
}

/** Midnight in Lagos for a "2026-12-07" key, as an instant. */
export function dayStart(key: string): Date {
  return new Date(Date.parse(`${key}T00:00:00Z`) - LAGOS_OFFSET_MS);
}

export function addDays(key: string, n: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday, for a day key. */
export function weekdayIndex(key: string): number {
  return (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The Monday of the week holding `key`. */
export function mondayOf(key: string): string {
  return addDays(key, -weekdayIndex(key));
}

export function isDayKey(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

/** "7 – 12 December", "28 December – 2 January". */
export function rangeLabel(fromKey: string, toKey: string): string {
  const a = dayStart(fromKey);
  const b = dayStart(toKey);
  const sameMonth = fromKey.slice(0, 7) === toKey.slice(0, 7);
  return sameMonth ? `${Number(fromKey.slice(8))} – ${dayMonthFmt.format(b)}` : `${dayMonthFmt.format(a)} – ${dayMonthFmt.format(b)}`;
}

export function monthLabel(key: string): string {
  return monthYearFmt.format(dayStart(key));
}

// Availability --------------------------------------------------------------------------------------

export const DAY_CODES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type DayCode = (typeof DAY_CODES)[number];

/** Does available_days (any spelling: "Mon", "monday") include the weekday of `key`? Same as the database. */
export function worksOn(availableDays: readonly string[], key: string): boolean {
  const code = DAY_CODES[weekdayIndex(key)].toLowerCase();
  return availableDays.some((d) => d.trim().slice(0, 3).toLowerCase() === code);
}

export function cleanDays(values: unknown[]): DayCode[] {
  const picked = new Set(values.map((v) => String(v).trim().slice(0, 3).toLowerCase()));
  return DAY_CODES.filter((d) => picked.has(d.toLowerCase()));
}

export const DURATIONS = [30, 45, 60] as const;
export const NOTICE_HOURS = [0, 1, 2, 4, 12, 24] as const;

export type AvailabilityInput = {
  days: unknown[];
  start: unknown;
  end: unknown;
  duration: unknown;
  notice: unknown;
  fee: unknown;
};

export type AvailabilityValue = {
  available_days: DayCode[];
  working_hours_start: string;
  working_hours_end: string;
  consultation_duration: number;
  booking_notice_hours: number;
  fee_chat: number;
};

export type AvailabilityErrors = Partial<Record<"days" | "hours" | "fee", string>>;

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function validateAvailability(input: AvailabilityInput): { value: AvailabilityValue | null; errors: AvailabilityErrors } {
  const errors: AvailabilityErrors = {};
  const days = cleanDays(Array.isArray(input.days) ? input.days : []);
  if (!days.length) errors.days = "Pick at least one day.";
  const start = String(input.start ?? "");
  const end = String(input.end ?? "");
  const duration = Number(input.duration);
  const notice = Number(input.notice);
  if (!TIME.test(start) || !TIME.test(end)) errors.hours = "Enter a start and end time.";
  else if (minutesOf(end) - minutesOf(start) < ((DURATIONS as readonly number[]).includes(duration) ? duration : 30)) {
    errors.hours = "End time must leave room for at least one session.";
  }
  if (!(DURATIONS as readonly number[]).includes(duration)) errors.hours ??= "Pick a session length.";
  const feeText = String(input.fee ?? "").replace(/[₦,\s]/g, "");
  const fee = Number(feeText);
  if (!feeText || !Number.isFinite(fee) || fee < 1000 || fee > 500000) errors.fee = "Enter a fee between ₦1,000 and ₦500,000.";
  if (Object.keys(errors).length) return { value: null, errors };
  return {
    value: {
      available_days: days,
      working_hours_start: start,
      working_hours_end: end,
      consultation_duration: duration,
      booking_notice_hours: (NOTICE_HOURS as readonly number[]).includes(notice) ? notice : 2,
      fee_chat: Math.round(fee),
    },
    errors,
  };
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** "9 AM – 5 PM" from "09:00:00", "17:00:00". */
export function hoursLabel(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const f = (t: string) => {
    const mins = minutesOf(t);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
  };
  return `${f(start)} – ${f(end)}`;
}

/** "Mon – Fri", "Mon, Wed, Fri", "Every day". */
export function daysLabel(days: readonly string[]): string | null {
  const picked = cleanDays([...days]);
  if (!picked.length) return null;
  if (picked.length === 7) return "Every day";
  const idx = picked.map((d) => DAY_CODES.indexOf(d));
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return contiguous && picked.length > 2 ? `${picked[0]} – ${picked[picked.length - 1]}` : picked.join(", ");
}

// Calendar --------------------------------------------------------------------------------------------

export type CalendarBlock = {
  id: string;
  /** Minutes after midnight (Lagos) the block starts, and its length. */
  startMin: number;
  lengthMin: number;
  label: string;
  tone: "session" | "done" | "missed";
  href: string;
};

export type CalendarDay = {
  key: string;
  weekday: string;
  dayNum: number;
  isToday: boolean;
  working: boolean;
  blocks: CalendarBlock[];
};

/**
 * The week grid: Mon–Sat, plus Sunday when it is a working day or has a session. Hours run from
 * the working hours (or 9 to 5), widened to fit every session.
 */
export function buildWeek(
  mondayKey: string,
  sessions: Session[],
  availability: { days: readonly string[]; start: string | null; end: string | null },
  now: Date,
): { days: CalendarDay[]; firstHour: number; lastHour: number } {
  const todayKey = lagosDayKey(now);
  const keys = Array.from({ length: 7 }, (_, i) => addDays(mondayKey, i));
  const days = keys.map((key) => {
    const blocks = sessions
      .filter((s) => HELD.includes(s.status) && lagosDayKey(new Date(s.scheduledAt)) === key)
      .map((s) => toBlock(s, now));
    return {
      key,
      weekday: DAY_CODES[weekdayIndex(key)],
      dayNum: Number(key.slice(8)),
      isToday: key === todayKey,
      working: worksOn(availability.days, key),
      blocks,
    };
  });
  const shown = days.filter((d, i) => i < 6 || d.working || d.blocks.length);

  let first = availability.start ? Math.floor(minutesOf(availability.start) / 60) : 9;
  let last = availability.end ? Math.ceil(minutesOf(availability.end) / 60) : 17;
  for (const d of shown) {
    for (const b of d.blocks) {
      first = Math.min(first, Math.floor(b.startMin / 60));
      last = Math.max(last, Math.ceil((b.startMin + b.lengthMin) / 60));
    }
  }
  if (last <= first) last = first + 8;
  return { days: shown, firstHour: first, lastHour: last };
}

function toBlock(s: Session, now: Date): CalendarBlock {
  const d = new Date(s.scheduledAt);
  const local = new Date(d.getTime() + LAGOS_OFFSET_MS);
  const phase = sessionPhase(s, now);
  return {
    id: s.id,
    startMin: local.getUTCHours() * 60 + local.getUTCMinutes(),
    lengthMin: s.durationMins,
    label: phase === "done" ? "Done" : phase === "missed" ? "Missed" : s.visitNumber <= 1 ? `${clock(d)} New` : `${clock(d)} Chat`,
    tone: phase === "done" ? "done" : phase === "missed" ? "missed" : "session",
    href: `/dietitian/patients/${s.patientId}`,
  };
}

/** "9", "12", "1" … the hour labels down the side of the week grid. */
export function hourLabel(h: number): string {
  return String(h % 12 === 0 ? 12 : h % 12);
}

/** The 6-week month grid starting on the Monday on or before the 1st. */
export function monthGrid(monthKey: string): string[] {
  const first = `${monthKey.slice(0, 7)}-01`;
  const start = mondayOf(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

// Patients ------------------------------------------------------------------------------------------

export type PatientSummary = {
  id: string;
  name: string;
  sessions: number;
  lastAt: string | null;
  nextAt: string | null;
};

/** Patients from this dietitian's sessions: those with an upcoming session first, then most recent. */
export function summarisePatients(sessions: Session[], now: Date): PatientSummary[] {
  const map = new Map<string, PatientSummary>();
  for (const s of sessions) {
    if (!HELD.includes(s.status)) continue;
    const p = map.get(s.patientId) ?? { id: s.patientId, name: s.patientName, sessions: 0, lastAt: null, nextAt: null };
    p.sessions += 1;
    const future = ["upcoming", "soon", "live"].includes(sessionPhase(s, now));
    if (future) {
      if (!p.nextAt || s.scheduledAt < p.nextAt) p.nextAt = s.scheduledAt;
    } else if (!p.lastAt || s.scheduledAt > p.lastAt) {
      p.lastAt = s.scheduledAt;
    }
    if (s.patientName && s.patientName !== "Deleted account") p.name = s.patientName;
    map.set(s.patientId, p);
  }
  return [...map.values()].sort((a, b) => {
    if (a.nextAt && b.nextAt) return a.nextAt.localeCompare(b.nextAt);
    if (a.nextAt || b.nextAt) return a.nextAt ? -1 : 1;
    return (b.lastAt ?? "").localeCompare(a.lastAt ?? "");
  });
}

/** Active = an upcoming session, or one in the last 60 days. */
export function activePatientCount(patients: PatientSummary[], now: Date): number {
  const since = new Date(now.getTime() - 60 * DAY_MS).toISOString();
  return patients.filter((p) => p.nextAt || (p.lastAt && p.lastAt >= since)).length;
}

// Licence -------------------------------------------------------------------------------------------

export type LicenceState = "valid" | "expiring" | "expired" | "unknown";

export function licenceState(expiry: string | null, now: Date): { state: LicenceState; daysLeft: number | null } {
  if (!expiry || !isDayKey(expiry)) return { state: "unknown", daysLeft: null };
  const daysLeft = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${lagosDayKey(now)}T00:00:00Z`)) / DAY_MS);
  if (daysLeft < 0) return { state: "expired", daysLeft };
  if (daysLeft <= 30) return { state: "expiring", daysLeft };
  return { state: "valid", daysLeft };
}

// Meal plans -----------------------------------------------------------------------------------------

export const MEAL_SLOTS = ["Breakfast", "Morning snack", "Lunch", "Afternoon snack", "Dinner", "Evening snack"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
export type PlanMeal = { slot: MealSlot; text: string };

/**
 * meal_plans.days holds [{ label, meals: [{ slot, text }] }]. Dietitians write one day that repeats
 * ("Every day"); anything else in the column is read as best it can be.
 */
export function readPlanMeals(days: unknown): PlanMeal[] {
  if (!Array.isArray(days)) return [];
  const first = days[0];
  const meals = first && typeof first === "object" && Array.isArray((first as { meals?: unknown }).meals) ? (first as { meals: unknown[] }).meals : [];
  const out: PlanMeal[] = [];
  for (const m of meals) {
    if (!m || typeof m !== "object") continue;
    const slot = (m as { slot?: unknown }).slot;
    const text = (m as { text?: unknown }).text;
    if (typeof text === "string" && text.trim() && MEAL_SLOTS.includes(slot as MealSlot)) out.push({ slot: slot as MealSlot, text: text.trim() });
  }
  return out;
}

export function planDays(meals: PlanMeal[]) {
  return [{ label: "Every day", meals }];
}

export type PlanInput = { title: unknown; calories: unknown; instructions: unknown; meals: Partial<Record<MealSlot, unknown>> };
export type PlanValue = { title: string; calories_per_day: number | null; dietary_instructions: string | null; meals: PlanMeal[] };
export type PlanErrors = Partial<Record<"title" | "calories" | "instructions" | "meals", string>>;

export function validatePlan(input: PlanInput): { value: PlanValue | null; errors: PlanErrors } {
  const errors: PlanErrors = {};
  const title = String(input.title ?? "").trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Give the plan a name, like “Week 3”.";
  else if (title.length > 80) errors.title = "Keep the name under 80 characters.";
  const calText = String(input.calories ?? "").replace(/[,\s]/g, "");
  let calories: number | null = null;
  if (calText) {
    calories = Number(calText);
    if (!Number.isInteger(calories) || calories < 800 || calories > 6000) errors.calories = "Enter a number between 800 and 6,000, or leave it empty.";
  }
  const instructions = String(input.instructions ?? "").trim();
  if (instructions.length > 1000) errors.instructions = "Keep the guidance under 1,000 characters.";
  const meals: PlanMeal[] = [];
  for (const slot of MEAL_SLOTS) {
    const text = String(input.meals?.[slot] ?? "").trim();
    if (text.length > 300) errors.meals = `Keep ${slot.toLowerCase()} under 300 characters.`;
    if (text) meals.push({ slot, text });
  }
  if (!meals.length) errors.meals ??= "Add at least one meal.";
  if (Object.keys(errors).length) return { value: null, errors };
  return { value: { title, calories_per_day: calories, dietary_instructions: instructions || null, meals }, errors };
}

/** "Week 3 · 1,600 kcal/day" */
export function planHeadline(title: string, calories: number | null): string {
  return calories ? `${title} · ${calories.toLocaleString("en-NG")} kcal/day` : title;
}

// Notes ---------------------------------------------------------------------------------------------------

export function validateNote(note: unknown, shared: unknown): { value: { note: string; recommendations: string | null } | null; error: string | null } {
  const n = String(note ?? "").trim();
  const r = String(shared ?? "").trim();
  if (!n) return { value: null, error: "Write the note first." };
  if (n.length > 4000 || r.length > 2000) return { value: null, error: "That note is too long. Split it into two." };
  return { value: { note: n, recommendations: r || null }, error: null };
}

// Chat ------------------------------------------------------------------------------------------------------

export const MAX_MESSAGE = 2000;

/** Same idea as private.has_contact_details, to warn before sending. The database decides. */
export function looksLikeContactDetails(body: string): boolean {
  const compact = body.replace(/[\s().-]/g, "");
  return /(\+?234|0)[789][01]\d{8}/.test(compact) || /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(body);
}

// Error text -----------------------------------------------------------------------------------------------

const ERRORS: Record<string, string> = {
  not_signed_in: "Please sign in again.",
  appointment_missing: "We couldn't find that session.",
  appointment_closed: "This session is already closed.",
  too_early: "It's too early for that. You can start 15 minutes before, and mark a no-show 15 minutes after the start.",
  unknown_action: "Something went wrong. Please try again.",
  thread_missing: "We couldn't find that chat.",
  chat_closed: "This chat is closed.",
  message_empty: "Write a message first.",
  message_too_long: "That message is too long. Split it into two.",
  plan_missing: "We couldn't find that meal plan.",
  not_your_patient: "This person isn't one of your patients.",
};

export function dietitianErrorMessage(code: string | null | undefined): string {
  return (code && ERRORS[code]) || "Something went wrong. Please try again.";
}

export function isKnownDietitianError(code: string | null | undefined): boolean {
  return Boolean(code && code in ERRORS);
}

export const BLOCKED_NOTE =
  "Not sent: phone numbers and email addresses can't be shared in chat, so bookings and payments stay protected on NutriChef.";
