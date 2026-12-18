// Pure helpers for dietitian consultations: goal filters, slot grouping, labels and error text.
// No server or browser imports, so the screens and the tests share them.

import type { Tone } from "@/components/ui/badge";

export type AppointmentStatus =
  | "pending_payment"
  | "booked"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show"
  | "disputed"
  | "refunded";

const LAGOS = "Africa/Lagos";

// Goal chips on "Book a dietitian". A dietitian matches when any of their goals, specialisations or
// specialty contains one of the words.
export const GOALS = [
  { slug: "weight-loss", label: "Weight loss", words: ["weight", "obesity"] },
  { slug: "diabetes", label: "Diabetes care", words: ["diabet", "blood sugar"] },
  { slug: "pregnancy", label: "Pregnancy", words: ["pregnan", "prenatal", "maternal", "antenatal"] },
  { slug: "sports", label: "Sports nutrition", words: ["sport", "athlet", "muscle"] },
  { slug: "heart", label: "Heart health", words: ["heart", "cardio", "blood pressure", "hypertension", "cholesterol"] },
  { slug: "gut", label: "Gut health", words: ["gut", "digest", "ibs"] },
] as const;

export type GoalSlug = (typeof GOALS)[number]["slug"];

export function goalBySlug(slug: string | null | undefined) {
  return GOALS.find((g) => g.slug === slug) ?? null;
}

export function matchesGoal(topics: readonly (string | null | undefined)[], slug: string | null | undefined): boolean {
  const goal = goalBySlug(slug);
  if (!goal) return true;
  const text = topics.filter(Boolean).join(" | ").toLowerCase();
  return goal.words.some((w) => text.includes(w));
}

/** "Amara Obi, RD". Long credential text is left for the profile, not the title. */
export function dietitianTitle(name: string, credentials: string | null | undefined): string {
  const c = credentials?.trim();
  return c && c.length <= 12 ? `${name.trim()}, ${c}` : name.trim();
}

/** "Weight management · Diabetes": the specialty, then specialisations, at most two. */
export function specialtyLine(specialty: string | null | undefined, specializations: readonly string[] = []): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [specialty, ...specializations]) {
    const v = s?.trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out.slice(0, 2).join(" · ");
}

// Lagos dates and times --------------------------------------------------------------------

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS, year: "numeric", month: "2-digit", day: "2-digit" });
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, weekday: "short" });
const dayNumFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: LAGOS, month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: LAGOS, hour: "numeric", minute: "2-digit", hour12: true });

/** "2026-12-14" in Lagos. */
export function lagosDayKey(d: Date): string {
  return dayKeyFmt.format(d);
}

/** "11:30 AM" in Lagos. */
export function formatTime(d: Date): string {
  return timeFmt.format(d).replace(/ /g, " ");
}

/** "Mon 7 · 11:30 AM", as on the booking button. */
export function formatSlot(d: Date): string {
  return `${weekdayFmt.format(d)} ${dayNumFmt.format(d)} · ${formatTime(d)}`;
}

/** "Today, 3:30 PM", "Tomorrow, 9:00 AM" or "Mon 7 Dec, 11:30 AM". */
export function formatWhen(d: Date, now: Date = new Date()): string {
  const key = lagosDayKey(d);
  const today = lagosDayKey(now);
  const tomorrow = lagosDayKey(new Date(now.getTime() + 86_400_000));
  if (key === today) return `Today, ${formatTime(d)}`;
  if (key === tomorrow) return `Tomorrow, ${formatTime(d)}`;
  return `${weekdayFmt.format(d)} ${dayNumFmt.format(d)} ${monthFmt.format(d)}, ${formatTime(d)}`;
}

export type Slot = { startsAt: string; label: string };
export type SlotDay = { key: string; weekday: string; dayNum: string; month: string; slots: Slot[] };

/** Open slots grouped by Lagos day, in order. Days without slots are left out. */
export function groupSlotsByDay(startTimes: readonly string[]): SlotDay[] {
  const days = new Map<string, SlotDay>();
  for (const iso of [...startTimes].sort()) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const key = lagosDayKey(d);
    let day = days.get(key);
    if (!day) {
      day = { key, weekday: weekdayFmt.format(d), dayNum: dayNumFmt.format(d), month: monthFmt.format(d), slots: [] };
      days.set(key, day);
    }
    day.slots.push({ startsAt: d.toISOString(), label: formatTime(d) });
  }
  return [...days.values()];
}

// Appointment state ------------------------------------------------------------------------

export function statusBadge(status: AppointmentStatus, scheduledAt: Date, now: Date = new Date()): { label: string; tone: Tone } {
  switch (status) {
    case "pending_payment":
      return { label: "Awaiting payment", tone: "warning" };
    case "booked":
    case "confirmed":
      return scheduledAt.getTime() <= now.getTime() ? { label: "Starting", tone: "success" } : { label: "Booked", tone: "success" };
    case "in_progress":
      return { label: "In progress", tone: "success" };
    case "completed":
      return { label: "Completed", tone: "neutral" };
    case "cancelled":
      return { label: "Cancelled", tone: "danger" };
    case "no_show":
      return { label: "Missed", tone: "danger" };
    case "disputed":
      return { label: "Under review", tone: "attention" };
    case "refunded":
      return { label: "Refunded", tone: "danger" };
  }
}

/** Still ahead or happening: shown under "Upcoming". */
export function isUpcoming(status: AppointmentStatus, scheduledAt: Date, durationMins: number, now: Date = new Date()): boolean {
  if (status === "in_progress") return true;
  if (status !== "booked" && status !== "confirmed" && status !== "pending_payment") return false;
  return scheduledAt.getTime() + durationMins * 60_000 > now.getTime();
}

/** Patients can cancel up to 2 hours before the start (same rule as cancel_my_appointment). */
export const CANCEL_CUTOFF_MS = 2 * 60 * 60 * 1000;

export function canCancel(status: AppointmentStatus, scheduledAt: Date, now: Date = new Date()): boolean {
  if (status === "pending_payment") return true;
  if (status !== "booked" && status !== "confirmed") return false;
  return scheduledAt.getTime() - now.getTime() >= CANCEL_CUTOFF_MS;
}

// Error text -------------------------------------------------------------------------------

const BOOKING_ERRORS = {
  not_signed_in: "Please sign in again.",
  bookings_paused: "Bookings are paused for a short while. Please try again later.",
  dietitian_missing: "This dietitian isn't taking bookings right now.",
  own_profile: "You can't book a consultation with yourself.",
  type_unavailable: "Consultations are by chat for now.",
  fee_missing: "This dietitian hasn't set a fee yet, so they can't be booked.",
  slot_taken: "Someone just booked that time. Please pick another.",
  clash: "You already have a consultation at that time.",
  price_changed: "The fee has changed. Please check the new price and book again.",
  test_payments_off: "Payments aren't switched on yet, so consultations can't be booked.",
  appointment_not_pending: "This booking has already been handled.",
  amount_mismatch: "The amount didn't match the booking. Please try again.",
  payment_start_failed: "We couldn't open the payment page. Please try again in a moment.",
  payments_unavailable: "Payments aren't switched on yet, so consultations can't be booked.",
} as const;

export type BookingErrorCode = keyof typeof BOOKING_ERRORS;

export function isBookingErrorCode(code: unknown): code is BookingErrorCode {
  return typeof code === "string" && code in BOOKING_ERRORS;
}

export function bookingErrorMessage(code: string | null | undefined): string {
  return isBookingErrorCode(code) ? BOOKING_ERRORS[code] : "We couldn't book that. Please try again.";
}

const CANCEL_ERRORS: Record<string, string> = {
  appointment_missing: "We couldn't find that consultation.",
  appointment_closed: "This consultation can no longer be cancelled.",
  too_late: "It's less than 2 hours to the start, so it can't be cancelled here. Please message your dietitian.",
};

export function cancelErrorMessage(code: string | null | undefined): string {
  return (code && CANCEL_ERRORS[code]) || "We couldn't cancel that. Please try again.";
}

const DELETE_ERRORS: Record<string, string> = {
  not_signed_in: "Please sign in again.",
  professional_account:
    "Your account also has a chef, vendor, rider, dietitian or admin role. Please contact support to close it, so payouts and records are handled first.",
  active_orders: "You have an order on its way. You can delete your account once it's delivered.",
  upcoming_appointments: "You have an upcoming consultation. Cancel it first, then delete your account.",
};

export function deleteErrorMessage(code: string | null | undefined): string {
  return (code && DELETE_ERRORS[code]) || "We couldn't delete your account. Please try again.";
}

export function isDeleteErrorCode(code: unknown): boolean {
  return typeof code === "string" && code in DELETE_ERRORS;
}

/** The word typed to confirm deleting the account. */
export const DELETE_CONFIRM_WORD = "DELETE";

export function confirmsDelete(typed: unknown): boolean {
  return typeof typed === "string" && typed.trim().toUpperCase() === DELETE_CONFIRM_WORD;
}
