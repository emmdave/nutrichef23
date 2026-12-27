import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCart, type Cart } from "@/lib/cart/server";
import { deliveryEstimate } from "@/lib/marketplace/format";
import { paymentsStatus } from "@/lib/payments";
import type { PaymentsStatus } from "@/lib/payments/types";
import { orderTotals, type ServiceFeeRule, type Totals } from "./core";

export type SavedAddress = {
  id: string;
  label: string | null;
  fullAddress: string;
  city: string | null;
  landmark: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  instructions: string | null;
  isDefault: boolean;
};

export type CheckoutKitchen = {
  type: "chef" | "fruit_and_blend";
  id: string;
  name: string;
  isOpen: boolean;
  etaMins: number | null;
};

export type CheckoutData = {
  cart: Cart;
  kitchen: CheckoutKitchen | null;
  address: SavedAddress | null;
  hasAddresses: boolean;
  delivery: { fee: number; distanceKm: number | null; tooFar: boolean } | null;
  serviceRule: ServiceFeeRule;
  /** Delivery counts as ₦0 until there is an address (delivery is null then). */
  totals: Totals;
  payments: PaymentsStatus;
  ordersPaused: boolean;
};

const ADDRESS_COLUMNS = "id, label, full_address, city, landmark, recipient_name, recipient_phone, delivery_instructions, is_default";

type AddressRow = {
  id: string;
  label: string | null;
  full_address: string;
  city: string | null;
  landmark: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  delivery_instructions: string | null;
  is_default: boolean;
};

function toAddress(row: AddressRow): SavedAddress {
  return {
    id: row.id,
    label: row.label,
    fullAddress: row.full_address,
    city: row.city,
    landmark: row.landmark,
    recipientName: row.recipient_name,
    recipientPhone: row.recipient_phone,
    instructions: row.delivery_instructions,
    isDefault: row.is_default,
  };
}

/** The customer's saved addresses, the default (or most recently used) first. */
export async function listAddresses(userId: string): Promise<SavedAddress[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("addresses")
    .select(ADDRESS_COLUMNS)
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`Could not load addresses: ${error.message}`);
  return data.map(toAddress);
}

/** Everything the checkout screen shows, priced the way place_order will price it. */
export async function getCheckout(userId: string): Promise<CheckoutData> {
  const supabase = await createClient();
  const [cart, addresses, feeResult, controlResult] = await Promise.all([
    getCart(userId),
    listAddresses(userId),
    supabase.from("fee_configuration").select("fee_type, fee_value").eq("service_type", "food_order").eq("active", true).maybeSingle(),
    supabase.from("system_control").select("pause_new_orders").maybeSingle(),
  ]);
  if (feeResult.error) throw new Error(`Could not load fees: ${feeResult.error.message}`);

  const serviceRule: ServiceFeeRule = feeResult.data
    ? { type: feeResult.data.fee_type === "percentage" ? "percentage" : "fixed", value: Number(feeResult.data.fee_value) }
    : null;
  const address = addresses[0] ?? null;

  let kitchen: CheckoutKitchen | null = null;
  if (cart.kitchen) {
    const k = cart.kitchen;
    const { data } =
      k.type === "chef"
        ? await supabase.from("chef_profiles").select("is_online, prep_time_mins").eq("id", k.id).maybeSingle()
        : await supabase.from("vendor_profiles").select("is_online, prep_time_mins").eq("id", k.id).maybeSingle();
    kitchen = { ...k, isOpen: Boolean(data?.is_online), etaMins: deliveryEstimate(data?.prep_time_mins ?? null) };
  }

  let delivery: CheckoutData["delivery"] = null;
  if (address && cart.kitchen) {
    const { data, error } = await supabase.rpc("quote_delivery", {
      p_address_id: address.id,
      p_kitchen_type: cart.kitchen.type,
      p_kitchen_id: cart.kitchen.id,
    });
    if (error) throw new Error(`Could not price delivery: ${error.message}`);
    const q = data[0];
    if (q) delivery = { fee: Number(q.fee), distanceKm: q.distance_km === null ? null : Number(q.distance_km), tooFar: q.too_far };
  }

  return {
    cart,
    kitchen,
    address,
    hasAddresses: addresses.length > 0,
    delivery,
    serviceRule,
    totals: orderTotals(cart.lines, delivery?.fee ?? 0, serviceRule),
    payments: paymentsStatus(),
    ordersPaused: Boolean(controlResult.data?.pause_new_orders),
  };
}
