import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PaymentProvider } from "./types";

/**
 * Stand-in for Monnify while it isn't connected. Takes no money: it confirms the order (or
 * consultation) at once as a test, which the database keeps as payment_status "unpaid" with is_test = true, so
 * it can never be mistaken for a paid order. The database refuses it once
 * system_control.allow_test_payments is switched off (do that before launch).
 */
export const testProvider: PaymentProvider = {
  id: "test",
  isTest: true,
  async start(order) {
    const admin = createAdminClient();
    const { error } = await admin.rpc("confirm_order_payment", {
      p_order_id: order.id,
      p_reference: `TEST-${order.orderNumber}`,
      p_amount: order.total,
      p_is_test: true,
    });
    if (error) return { kind: "failed", message: error.message };
    return { kind: "confirmed" };
  },
  async startAppointment(appointment) {
    const admin = createAdminClient();
    const { error } = await admin.rpc("confirm_appointment_payment", {
      p_appointment_id: appointment.id,
      p_reference: `TEST-${appointment.bookingReference}`,
      p_amount: appointment.total,
      p_is_test: true,
    });
    if (error) return { kind: "failed", message: error.message };
    return { kind: "confirmed" };
  },
};
