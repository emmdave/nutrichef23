// Checkout maths and checks shared by the checkout screen and its Server Action. Pure, so unit tested.
// The database function public.place_order prices the order for real. The screen shows the
// delivery fee from public.quote_delivery (the same SQL) and works out the rest here; place_order
// refuses the order if the total it shows ever differs from the real one.

export type ServiceFeeRule = { type: "fixed" | "percentage"; value: number } | null;

export function serviceFee(rule: ServiceFeeRule, subtotal: number): number {
  if (!rule) return 0;
  return rule.type === "fixed" ? rule.value : Math.round((subtotal * rule.value) / 100);
}

export type Totals = { subtotal: number; delivery: number; service: number; total: number };

export function orderTotals(lines: { price: number; quantity: number }[], delivery: number, rule: ServiceFeeRule): Totals {
  const subtotal = lines.reduce((n, l) => n + l.price * l.quantity, 0);
  const service = serviceFee(rule, subtotal);
  return { subtotal, delivery, service, total: subtotal + delivery + service };
}

// Scheduling --------------------------------------------------------------------------
// Lagos is UTC+1 all year (no daylight saving), so a local time is turned into an instant by
// adding the fixed offset.

export const SCHEDULE_MIN_MINS = 45;
export const SCHEDULE_MAX_DAYS = 7;

/** "2026-12-14T18:30" (a datetime-local value, Lagos time) → Date, or null if malformed. */
export function parseLagosLocal(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+01:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** A Date as a datetime-local value in Lagos time. */
export function toLagosLocal(date: Date): string {
  return new Date(date.getTime() + 60 * 60 * 1000).toISOString().slice(0, 16);
}

/** The earliest and latest times a customer can schedule for, as datetime-local values. */
export function scheduleWindow(now: Date): { min: string; max: string } {
  const min = new Date(now.getTime() + SCHEDULE_MIN_MINS * 60 * 1000);
  min.setUTCMinutes(Math.ceil(min.getUTCMinutes() / 15) * 15, 0, 0);
  const max = new Date(now.getTime() + SCHEDULE_MAX_DAYS * 24 * 60 * 60 * 1000);
  return { min: toLagosLocal(min), max: toLagosLocal(max) };
}

export function isSchedulable(when: Date, now: Date): boolean {
  const t = when.getTime() - now.getTime();
  return t >= (SCHEDULE_MIN_MINS - 5) * 60 * 1000 && t <= SCHEDULE_MAX_DAYS * 24 * 60 * 60 * 1000;
}

/** "Today, 6:30 PM" / "Tomorrow, 12:00 PM" / "Fri 18 Dec, 9:00 AM", in Lagos time. */
export function formatScheduled(when: Date, now: Date): string {
  const day = (d: Date) => toLagosLocal(d).slice(0, 10);
  const time = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" })
    .format(when)
    .toUpperCase();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  if (day(when) === day(now)) return `Today, ${time}`;
  if (day(when) === day(tomorrow)) return `Tomorrow, ${time}`;
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(when);
  return `${date}, ${time}`;
}

// Errors from place_order / confirm_order_payment ----------------------------------------

const MESSAGES: Record<string, string> = {
  cart_empty: "Your cart is empty.",
  cart_changed: "Something in your cart changed (a dish sold out or was removed). We've refreshed it, please check and try again.",
  price_changed: "Prices or fees changed while you were checking out. We've refreshed your total, please check it and try again.",
  address_missing: "Please choose a delivery address.",
  kitchen_closed: "This kitchen is closed right now. You can schedule your order for later.",
  too_far: "This address is too far from the kitchen for delivery.",
  bad_schedule: "Please pick a delivery time between 45 minutes and 7 days from now.",
  bad_payment_method: "Please choose a payment method.",
  orders_paused: "NutriChef isn't taking new orders right now. Please try again a little later.",
  not_signed_in: "Please sign in again.",
  ingredients_short: "The shop doesn't have enough of one ingredient for all of this. Lower a quantity or change a blend, then try again.",
  out_of_stock: "A dish sold out just as you ordered. Your order wasn't sent; please check your cart.",
  test_payments_off: "Test orders are switched off. Payments aren't available yet.",
  payment_start_failed: "We couldn't open the payment page. Your order is saved; please try again in a moment.",
  payments_unavailable: "Online payments aren't switched on yet, so orders can't be placed.",
};

/** A sentence for an error code raised by the checkout database functions, or a general one. */
export function checkoutErrorMessage(code: string | null | undefined): string {
  return (code && MESSAGES[code]) || "We couldn't place your order. Please try again.";
}

export function isCheckoutErrorCode(code: string | null | undefined): boolean {
  return Boolean(code && code in MESSAGES);
}

// Addresses ---------------------------------------------------------------------------

export type AddressInput = {
  label: string;
  fullAddress: string;
  city: string;
  landmark: string;
  recipientName: string;
  recipientPhone: string;
  instructions: string;
};

export type AddressErrors = Partial<Record<keyof AddressInput, string>>;

/** 0803 123 4567, +234 803 123 4567, 2348031234567 → "+2348031234567"; anything else → null. */
export function normaliseNigerianPhone(value: string): string | null {
  const digits = value.replace(/[\s()-]/g, "");
  const m = /^(?:\+?234|0)([789][01]\d{8})$/.exec(digits);
  return m ? `+234${m[1]}` : null;
}

export function validateAddress(raw: Partial<Record<keyof AddressInput, unknown>>): { value: AddressInput; errors: AddressErrors } {
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
  const value: AddressInput = {
    label: text(raw.label, 30),
    fullAddress: text(raw.fullAddress, 200),
    city: text(raw.city, 60),
    landmark: text(raw.landmark, 120),
    recipientName: text(raw.recipientName, 80),
    recipientPhone: text(raw.recipientPhone, 20),
    instructions: text(raw.instructions, 200),
  };
  const errors: AddressErrors = {};
  if (value.fullAddress.length < 8) errors.fullAddress = "Enter the street address with the house number.";
  if (!value.city) errors.city = "Enter the area or city, e.g. Lekki Phase 1.";
  const phone = normaliseNigerianPhone(value.recipientPhone);
  if (!phone) errors.recipientPhone = "Enter a Nigerian phone number the rider can call, e.g. 0803 123 4567.";
  else value.recipientPhone = phone;
  return { value, errors };
}
