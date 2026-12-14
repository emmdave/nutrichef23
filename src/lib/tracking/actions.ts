"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { isDeliveryCode, verifyOutcome, type VerifyOutcome } from "./core";

/**
 * The rider enters the customer's 4-digit code to complete a delivery. For the rider app (task 10):
 * call this from the active trip screen with <CodeInput length={4}>. The database function
 * verify_delivery_code checks that the caller is this order's rider, counts wrong codes (5 locks it)
 * and marks the order delivered. The rider is only ever told right or wrong, never the code.
 */
export async function verifyDeliveryCode(orderId: string, code: string): Promise<VerifyOutcome> {
  const access = await checkAccess("rider");
  if (!access.ok) return verifyOutcome(null, "not_signed_in");
  if (!isUuid(orderId)) return verifyOutcome(null, "order_missing");
  if (!isDeliveryCode(code)) return verifyOutcome(null, "bad_code");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_delivery_code", { p_order_id: orderId, p_code: code });
  if (error) {
    const known = ["bad_code", "not_picked_up", "order_missing", "not_signed_in", "no_code"].includes(error.message);
    if (!known) console.error("verify_delivery_code failed", error);
    return verifyOutcome(null, known ? error.message : "unknown");
  }
  const outcome = verifyOutcome(data?.[0] ?? null, null);
  if (outcome.ok) refresh();
  return outcome;
}
