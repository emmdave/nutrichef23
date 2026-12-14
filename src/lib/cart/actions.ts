"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { MAX_QUANTITY, isUuid, setLineQuantity } from "./core";
import { readCartLines, resolveLines, saveCartLines } from "./server";

export type CartActionResult =
  | { ok: true }
  | { ok: false; reason: "other-kitchen"; kitchenName: string }
  | { ok: false; reason: "unavailable" | "error"; message: string };

/**
 * Set how many of a chef's dish are in the signed-in customer's cart (0 removes it).
 * A cart holds one kitchen's food: adding from another kitchen returns "other-kitchen" unless
 * `startNewCart` is true, which empties the cart first. Prices are never taken from the browser.
 */
export async function setCartQuantity(input: { menuItemId: string; quantity: number; startNewCart?: boolean }): Promise<CartActionResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return { ok: false, reason: "error", message: "Please sign in again." };
  const { menuItemId, quantity, startNewCart = false } = input ?? {};
  if (!isUuid(menuItemId) || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    return { ok: false, reason: "error", message: "That quantity can't be added." };
  }

  try {
    const supabase = await createClient();
    const userId = access.session.userId;
    const current = await resolveLines(supabase, await readCartLines(supabase, userId));

    if (quantity > 0) {
      const { data: item, error } = await supabase
        .from("menu_items")
        .select("id, is_available, stock_quantity, chef_profiles!inner(id, full_name, verification_status)")
        .eq("id", menuItemId)
        .eq("chef_profiles.verification_status", "verified")
        .maybeSingle();
      if (error) throw error;
      if (!item || !item.is_available || item.stock_quantity === 0) {
        return { ok: false, reason: "unavailable", message: "Sorry, this dish isn't available right now." };
      }
      if (item.stock_quantity !== null && quantity > item.stock_quantity) {
        return { ok: false, reason: "unavailable", message: `Only ${item.stock_quantity} left today.` };
      }
      const other = current.find((l) => l.kitchen.type !== "chef" || l.kitchen.id !== item.chef_profiles.id);
      if (other && !startNewCart) return { ok: false, reason: "other-kitchen", kitchenName: other.kitchen.name };
      const base = other ? [] : current.map(({ menu_item_id, quantity: q }) => ({ menu_item_id, quantity: q }));
      await saveCartLines(supabase, userId, setLineQuantity(base, menuItemId, quantity));
    } else {
      const base = current.map(({ menu_item_id, quantity: q }) => ({ menu_item_id, quantity: q }));
      await saveCartLines(supabase, userId, setLineQuantity(base, menuItemId, 0));
    }
  } catch (err) {
    console.error("setCartQuantity failed", err);
    return { ok: false, reason: "error", message: "Couldn't update your cart. Please try again." };
  }

  refresh();
  return { ok: true };
}

