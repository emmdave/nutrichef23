// The payment step of checkout, kept behind one small interface so Monnify can be plugged in at
// launch without touching the checkout screen or the order code.
//
// Flow: place_order creates a pending_payment order → provider.start() → either the order is
// confirmed straight away (test stub) or the customer is sent to the provider's page and the
// provider's webhook confirms it later with confirm_order_payment.

export type PaymentProviderId = "test" | "monnify";

export type PaymentOrder = {
  id: string;
  orderNumber: string;
  /** Whole naira, as priced by the database. */
  total: number;
  paymentMethod: "card" | "bank_transfer";
  customerEmail: string | null;
  customerName: string | null;
};

/** A dietitian consultation waiting for payment (public.book_consultation made it). */
export type PaymentAppointment = {
  id: string;
  bookingReference: string;
  /** Whole naira, as priced by the database. */
  total: number;
  customerEmail: string | null;
  customerName: string | null;
};

export type PaymentStart =
  /** Payment is settled; show the order. */
  | { kind: "confirmed" }
  /** Send the customer to the provider's checkout page; its webhook confirms the order. */
  | { kind: "redirect"; url: string }
  | { kind: "failed"; message: string };

export interface PaymentProvider {
  id: PaymentProviderId;
  /** True when orders it confirms are not real payments. */
  isTest: boolean;
  start(order: PaymentOrder): Promise<PaymentStart>;
  /** Same as start, for a consultation; settles with confirm_appointment_payment. */
  startAppointment(appointment: PaymentAppointment): Promise<PaymentStart>;
}

/** What the checkout screen needs to know about payments, safe to send to the browser. */
export type PaymentsStatus =
  | { available: true; provider: PaymentProviderId; isTest: boolean }
  | { available: false; reason: string };
