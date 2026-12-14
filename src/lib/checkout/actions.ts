"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { getPaymentProvider } from "@/lib/payments";
import { checkoutErrorMessage, isCheckoutErrorCode, isSchedulable, parseLagosLocal, validateAddress, type AddressErrors } from "./core";

export type PlaceOrderInput = {
  /** A fresh id per visit to checkout: retries and double taps reuse it, so only one order is made. */
  checkoutReference: string;
  addressId: string;
  paymentMethod: "card" | "bank_transfer";
  /** null = as soon as possible; otherwise a datetime-local value in Lagos time. */
  scheduledLocal: string | null;
  note: string;
  /** The total the customer saw. The order is refused if the real total differs. */
  expectedTotal: number;
};

export type PlaceOrderResult = { ok: false; message: string; refreshed: boolean };

/**
 * Place the signed-in customer's cart as an order, then run the payment step. The database
 * (public.place_order) reads the cart and prices everything; nothing here sets a price.
 * On success this redirects to the order (or to the payment page, once Monnify is added).
 */
export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return { ok: false, message: "Please sign in again.", refreshed: false };
  const { checkoutReference, addressId, paymentMethod, scheduledLocal, note, expectedTotal } = input ?? {};

  if (!isUuid(checkoutReference)) return { ok: false, message: checkoutErrorMessage(null), refreshed: false };
  if (!isUuid(addressId)) return { ok: false, message: checkoutErrorMessage("address_missing"), refreshed: false };
  if (paymentMethod !== "card" && paymentMethod !== "bank_transfer") {
    return { ok: false, message: checkoutErrorMessage("bad_payment_method"), refreshed: false };
  }
  let scheduledFor: string | undefined;
  if (scheduledLocal) {
    const when = parseLagosLocal(scheduledLocal);
    if (!when || !isSchedulable(when, new Date())) return { ok: false, message: checkoutErrorMessage("bad_schedule"), refreshed: false };
    scheduledFor = when.toISOString();
  }
  if (typeof expectedTotal !== "number" || !Number.isFinite(expectedTotal)) {
    return { ok: false, message: checkoutErrorMessage(null), refreshed: false };
  }

  const provider = getPaymentProvider();
  if (!provider) return { ok: false, message: "Online payments aren't switched on yet, so orders can't be placed.", refreshed: false };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", {
    p_address_id: addressId,
    p_checkout_reference: checkoutReference,
    p_payment_method: paymentMethod,
    p_scheduled_for: scheduledFor,
    p_note: typeof note === "string" ? note.slice(0, 500) : undefined,
    p_expected_total: expectedTotal,
  });
  if (error || !data?.[0]) {
    const code = error?.message;
    if (!isCheckoutErrorCode(code)) console.error("place_order failed", error);
    const stale = code === "cart_changed" || code === "price_changed" || code === "cart_empty";
    if (stale) refresh();
    return { ok: false, message: checkoutErrorMessage(code), refreshed: stale };
  }

  const order = data[0];
  const start = await provider.start({
    id: order.order_id,
    orderNumber: order.order_number,
    total: Number(order.total),
    paymentMethod,
    customerEmail: access.session.email,
    customerName: access.session.fullName,
  });

  if (start.kind === "redirect") redirect(start.url);
  if (start.kind === "failed") {
    if (!isCheckoutErrorCode(start.message)) console.error("payment start failed", start.message);
    return { ok: false, message: checkoutErrorMessage(start.message), refreshed: false };
  }
  redirect(`/orders/${order.order_id}`);
}

// Addresses ---------------------------------------------------------------------------

export type AddressFormState = { errors: AddressErrors; message: string | null; values: Record<string, string> };

/** Make one of the customer's addresses the one checkout uses (the default). */
async function makeDefault(userId: string, addressId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("addresses")
    .update({ is_default: true })
    .eq("id", addressId)
    .eq("user_id", userId)
    .select("id");
  if (error || !data.length) throw new Error("Couldn't choose that address.");
  await supabase.from("addresses").update({ is_default: false }).eq("user_id", userId).neq("id", addressId);
}

export async function chooseAddress(addressId: string) {
  const access = await checkAccess("customer");
  if (!access.ok) redirect("/sign-in");
  if (!isUuid(addressId)) throw new Error("Unknown address.");
  await makeDefault(access.session.userId, addressId);
  redirect("/cart");
}

/** Save a new delivery address from the address form and use it for this order. */
export async function addAddress(_prev: AddressFormState, form: FormData): Promise<AddressFormState> {
  const access = await checkAccess("customer");
  if (!access.ok) return { errors: {}, message: "Please sign in again.", values: {} };
  const fields = ["label", "fullAddress", "city", "landmark", "recipientName", "recipientPhone", "instructions"] as const;
  const raw = Object.fromEntries(fields.map((f) => [f, form.get(f)]));
  const values = Object.fromEntries(fields.map((f) => [f, typeof raw[f] === "string" ? (raw[f] as string) : ""]));
  const { value, errors } = validateAddress(raw);
  if (Object.keys(errors).length) return { errors, message: null, values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("addresses")
    .insert({
      label: value.label || null,
      full_address: value.fullAddress,
      city: value.city,
      state: "Lagos",
      landmark: value.landmark || null,
      recipient_name: value.recipientName || null,
      recipient_phone: value.recipientPhone,
      delivery_instructions: value.instructions || null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("addAddress failed", error);
    return { errors: {}, message: "Couldn't save the address. Please try again.", values };
  }
  try {
    await makeDefault(access.session.userId, data.id);
  } catch {
    // Saved but not made default: checkout still lists it.
  }
  redirect("/cart");
}
