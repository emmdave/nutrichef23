"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getPaymentProvider } from "@/lib/payments";
import { createClient } from "@/lib/supabase/server";
import { bookingErrorMessage, cancelErrorMessage, isBookingErrorCode } from "./core";

export type BookInput = {
  dietitianId: string;
  /** ISO start time, one of the open slots shown. */
  startsAt: string;
  /** A fresh id per visit to the booking screen: a retry or double tap reuses it. */
  checkoutReference: string;
  /** The total the customer saw. The booking is refused if the real total differs. */
  expectedTotal: number;
};

export type BookResult = { ok: false; message: string; refreshed: boolean };

/**
 * Book a chat consultation for the signed-in customer, then run the payment step (test stub until
 * Monnify). public.book_consultation checks the slot and sets the price; nothing here does.
 * On success this redirects to the consultation.
 */
export async function bookConsultation(input: BookInput): Promise<BookResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return { ok: false, message: "Please sign in again.", refreshed: false };
  const { dietitianId, startsAt, checkoutReference, expectedTotal } = input ?? {};
  if (!isUuid(dietitianId) || !isUuid(checkoutReference)) return { ok: false, message: bookingErrorMessage(null), refreshed: false };
  const when = typeof startsAt === "string" ? new Date(startsAt) : null;
  if (!when || Number.isNaN(when.getTime())) return { ok: false, message: "Please pick a time.", refreshed: false };
  if (typeof expectedTotal !== "number" || !Number.isFinite(expectedTotal)) {
    return { ok: false, message: bookingErrorMessage(null), refreshed: false };
  }

  const provider = getPaymentProvider();
  if (!provider) return { ok: false, message: "Online payments aren't switched on yet, so consultations can't be booked.", refreshed: false };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_consultation", {
    p_dietitian_profile_id: dietitianId,
    p_scheduled_at: when.toISOString(),
    p_checkout_reference: checkoutReference,
    p_consultation_type: "chat",
    p_expected_total: expectedTotal,
  });
  if (error || !data?.[0]) {
    const code = error?.message;
    if (!isBookingErrorCode(code)) console.error("book_consultation failed", error);
    const stale = code === "slot_taken" || code === "price_changed" || code === "dietitian_missing";
    if (stale) refresh();
    return { ok: false, message: bookingErrorMessage(code), refreshed: stale };
  }

  const booking = data[0];
  const start = await provider.startAppointment({
    id: booking.appointment_id,
    bookingReference: booking.booking_reference,
    total: Number(booking.total),
    customerEmail: access.session.email,
    customerName: access.session.fullName,
  });
  if (start.kind === "redirect") redirect(start.url);
  if (start.kind === "failed") {
    if (!isBookingErrorCode(start.message)) console.error("consultation payment start failed", start.message);
    if (start.message === "slot_taken") refresh();
    return { ok: false, message: bookingErrorMessage(start.message), refreshed: start.message === "slot_taken" };
  }
  redirect(`/appointments/${booking.appointment_id}`);
}

export type CancelResult = { ok: true } | { ok: false; message: string };

/** Cancel one of the signed-in customer's consultations (up to 2 hours before it starts). */
export async function cancelAppointment(appointmentId: string): Promise<CancelResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return { ok: false, message: "Please sign in again." };
  if (!isUuid(appointmentId)) return { ok: false, message: cancelErrorMessage("appointment_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_my_appointment", { p_appointment_id: appointmentId });
  if (error) {
    if (!["appointment_missing", "appointment_closed", "too_late"].includes(error.message)) console.error("cancel_my_appointment failed", error);
    return { ok: false, message: cancelErrorMessage(error.message) };
  }
  refresh();
  return { ok: true };
}
