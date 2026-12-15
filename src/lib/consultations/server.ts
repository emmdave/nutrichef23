import "server-only";
import { createClient } from "@/lib/supabase/server";
import { paymentsStatus } from "@/lib/payments";
import type { PaymentsStatus } from "@/lib/payments/types";
import { serviceFee } from "@/lib/checkout/core";
import { dietitianTitle, matchesGoal, specialtyLine, type AppointmentStatus } from "./core";

// Customer-facing reads for dietitians and consultations. Like the chef queries, every listing
// asks for verified dietitians explicitly (and a licence that hasn't expired), so a dietitian or
// admin browsing the customer app sees what customers see.

export type DietitianSummary = {
  id: string;
  name: string;
  title: string;
  specialtyLine: string;
  photoUrl: string | null;
  experienceYears: number | null;
  languages: string[];
  rating: number | null;
  reviewCount: number;
  durationMins: number;
  /** Chat fee (or the first-consultation fee); null when not set, and then not bookable. */
  fee: number | null;
  acceptingBookings: boolean;
};

export type DietitianDetails = DietitianSummary & { bio: string | null; city: string; topics: string[] };

const COLUMNS =
  "id, full_name, credentials, specialty, specializations, goals, languages, bio, photo_url, experience_years, city, rating, review_count, consultation_duration, fee_chat, fee_initial, accepting_bookings, licence_expiry";

type Row = {
  id: string;
  full_name: string;
  credentials: string | null;
  specialty: string | null;
  specializations: string[];
  goals: string[];
  languages: string[];
  bio: string | null;
  photo_url: string | null;
  experience_years: number | null;
  city: string;
  rating: number | null;
  review_count: number;
  consultation_duration: number;
  fee_chat: number | null;
  fee_initial: number | null;
  accepting_bookings: boolean;
  licence_expiry: string | null;
};

function lagosToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

function toDetails(row: Row): DietitianDetails {
  const fee = row.fee_chat ?? row.fee_initial;
  return {
    id: row.id,
    name: row.full_name.trim(),
    title: dietitianTitle(row.full_name, row.credentials),
    specialtyLine: specialtyLine(row.specialty, row.specializations),
    photoUrl: row.photo_url,
    experienceYears: row.experience_years,
    languages: row.languages,
    rating: row.rating === null ? null : Number(row.rating),
    reviewCount: row.review_count,
    durationMins: row.consultation_duration,
    fee: fee === null ? null : Number(fee),
    acceptingBookings: row.accepting_bookings,
    bio: row.bio,
    city: row.city,
    topics: [row.specialty ?? "", ...row.specializations, ...row.goals].filter(Boolean),
  };
}

/** Verified, licensed dietitians, those taking bookings first, then best rated. */
export async function listDietitians({ goal }: { goal?: string | null } = {}): Promise<DietitianSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dietitian_profiles")
    .select(COLUMNS)
    .eq("verification_status", "verified")
    .or(`licence_expiry.is.null,licence_expiry.gte.${lagosToday()}`)
    .order("accepting_bookings", { ascending: false })
    .order("rating", { ascending: false, nullsFirst: false })
    .order("review_count", { ascending: false })
    .limit(60);
  if (error) throw new Error(`Could not load dietitians: ${error.message}`);
  return (data as Row[]).map(toDetails).filter((d) => matchesGoal(d.topics, goal));
}

export type BookingData = {
  dietitian: DietitianDetails;
  /** Open start times (ISO), next 14 days. */
  slots: string[];
  /** Service fee from Fees & settings ("consultation"), ₦0 when none is set. */
  serviceFee: number;
  /** Consultation fee + service fee: what book_consultation will charge. */
  total: number;
  payments: PaymentsStatus;
  bookingsPaused: boolean;
};

/** One verified, licensed dietitian with their open times, or null. */
export async function getBooking(dietitianId: string): Promise<BookingData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dietitian_profiles")
    .select(COLUMNS)
    .eq("id", dietitianId)
    .eq("verification_status", "verified")
    .or(`licence_expiry.is.null,licence_expiry.gte.${lagosToday()}`)
    .maybeSingle();
  if (error) throw new Error(`Could not load dietitian: ${error.message}`);
  if (!data) return null;

  const [slots, control, feeRule] = await Promise.all([
    supabase.rpc("dietitian_open_slots", { p_dietitian_profile_id: dietitianId, p_days: 14 }),
    supabase.from("system_control").select("pause_new_orders").maybeSingle(),
    supabase.from("fee_configuration").select("fee_type, fee_value").eq("service_type", "consultation").eq("active", true).maybeSingle(),
  ]);
  if (slots.error) throw new Error(`Could not load times: ${slots.error.message}`);
  if (feeRule.error) throw new Error(`Could not load fees: ${feeRule.error.message}`);
  const dietitian = toDetails(data as Row);
  const fee = dietitian.fee ?? 0;
  const service = feeRule.data
    ? serviceFee({ type: feeRule.data.fee_type === "percentage" ? "percentage" : "fixed", value: Number(feeRule.data.fee_value) }, fee)
    : 0;
  return {
    dietitian,
    slots: (slots.data ?? []).map((s) => s.starts_at),
    serviceFee: service,
    total: fee + service,
    payments: paymentsStatus(),
    bookingsPaused: Boolean(control.data?.pause_new_orders),
  };
}

export type AppointmentSummary = {
  id: string;
  reference: string;
  dietitianId: string;
  dietitianUserId: string;
  dietitianName: string;
  type: "chat" | "voice" | "video";
  scheduledAt: string;
  durationMins: number;
  status: AppointmentStatus;
  fee: number;
  serviceFee: number;
  total: number;
  isTest: boolean;
  paid: boolean;
  refundStatus: "none" | "pending" | "partial" | "full";
  cancellationReason: string | null;
};

const APPT_COLUMNS =
  "id, booking_reference, dietitian_profile_id, dietitian_user_id, dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, service_fee, total, is_test, payment_status, refund_status, cancellation_reason";

type ApptRow = {
  id: string;
  booking_reference: string;
  dietitian_profile_id: string;
  dietitian_user_id: string;
  dietitian_name: string | null;
  consultation_type: "chat" | "voice" | "video";
  scheduled_at: string;
  duration_minutes: number;
  status: AppointmentStatus;
  consultation_fee: number;
  service_fee: number;
  total: number;
  is_test: boolean;
  payment_status: "unpaid" | "paid" | "refunded";
  refund_status: "none" | "pending" | "partial" | "full";
  cancellation_reason: string | null;
};

function toAppointment(row: ApptRow): AppointmentSummary {
  return {
    id: row.id,
    reference: row.booking_reference,
    dietitianId: row.dietitian_profile_id,
    dietitianUserId: row.dietitian_user_id,
    dietitianName: row.dietitian_name?.trim() || "Your dietitian",
    type: row.consultation_type,
    scheduledAt: row.scheduled_at,
    durationMins: row.duration_minutes,
    status: row.status,
    fee: Number(row.consultation_fee),
    serviceFee: Number(row.service_fee),
    total: Number(row.total),
    isTest: row.is_test,
    paid: row.payment_status === "paid",
    refundStatus: row.refund_status,
    cancellationReason: row.cancellation_reason,
  };
}

/**
 * The signed-in customer's consultations as the patient. Unpaid bookings whose payment never
 * finished are left out (they only hold a slot for 20 minutes).
 */
export async function listMyAppointments(userId: string): Promise<AppointmentSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select(APPT_COLUMNS)
    .eq("patient_id", userId)
    .neq("status", "pending_payment")
    .order("scheduled_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load consultations: ${error.message}`);
  return (data as ApptRow[]).map(toAppointment);
}

/** One of the signed-in customer's own consultations, or null. */
export async function getMyAppointment(userId: string, id: string): Promise<AppointmentSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").select(APPT_COLUMNS).eq("id", id).eq("patient_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load consultation: ${error.message}`);
  return data ? toAppointment(data as ApptRow) : null;
}
