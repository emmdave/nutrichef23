"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { chefDisplayName } from "@/lib/marketplace/format";
import { BLEND_MAX_INGREDIENTS, MAX_QUANTITY, addBlendLine, isUuid, normaliseBlend, setLineQuantity } from "./core";
import { readCartLines, resolveLines, saveCartLines, toStored, type Kitchen } from "./server";

export type CartActionResult =
  | { ok: true }
  | { ok: false; reason: "other-kitchen"; kitchenName: string }
  | { ok: false; reason: "unavailable" | "error"; message: string };

const SIGN_IN: CartActionResult = { ok: false, reason: "error", message: "Please sign in again." };
const FAILED: CartActionResult = { ok: false, reason: "error", message: "Couldn't update your cart. Please try again." };

/**
 * Set how many of a dish or blend are in the signed-in customer's cart (0 removes it).
 * `menuItemId` adds or changes a chef's dish or a shop's blend; `lineKey` changes a line already in
 * the cart (a custom blend's key). A cart holds one kitchen's food: adding from another kitchen
 * returns "other-kitchen" unless `startNewCart` is true, which empties the cart first.
 * Prices are never taken from the browser.
 */
export async function setCartQuantity(input: {
  menuItemId?: string;
  lineKey?: string;
  quantity: number;
  startNewCart?: boolean;
}): Promise<CartActionResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return SIGN_IN;
  const { menuItemId, lineKey, quantity, startNewCart = false } = input ?? {};
  const key = menuItemId ?? lineKey;
  const validKey = isUuid(menuItemId) || (menuItemId === undefined && typeof lineKey === "string" && lineKey.length <= 400);
  if (!validKey || !key || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    return { ok: false, reason: "error", message: "That quantity can't be added." };
  }

  try {
    const supabase = await createClient();
    const userId = access.session.userId;
    const current = await resolveLines(supabase, await readCartLines(supabase, userId));
    const stored = current.map(toStored);

    if (quantity > 0 && menuItemId) {
      const { data: item, error } = await supabase
        .from("menu_items")
        .select(
          "id, is_available, ingredients_short, stock_quantity, chef_profiles(id, full_name, verification_status), vendor_profiles(id, business_name, verification_status)",
        )
        .eq("id", menuItemId)
        .maybeSingle();
      if (error) throw error;
      let kitchen: Kitchen | null = null;
      if (item?.chef_profiles?.verification_status === "verified") {
        kitchen = { type: "chef", id: item.chef_profiles.id, name: chefDisplayName(item.chef_profiles.full_name) };
      } else if (item?.vendor_profiles?.verification_status === "verified") {
        kitchen = { type: "fruit_and_blend", id: item.vendor_profiles.id, name: item.vendor_profiles.business_name };
      }
      if (!item || !kitchen || !item.is_available || item.ingredients_short || item.stock_quantity === 0) {
        return { ok: false, reason: "unavailable", message: "Sorry, this isn't available right now." };
      }
      if (item.stock_quantity !== null && quantity > item.stock_quantity) {
        return { ok: false, reason: "unavailable", message: `Only ${item.stock_quantity} left today.` };
      }
      const other = current.find((l) => l.kitchen.type !== kitchen.type || l.kitchen.id !== kitchen.id);
      if (other && !startNewCart) return { ok: false, reason: "other-kitchen", kitchenName: other.kitchen.name };
      await saveCartLines(supabase, userId, setLineQuantity(other ? [] : stored, menuItemId, quantity));
    } else {
      // Changing or removing a line that is already in the cart: no new kitchen involved.
      if (!current.some((l) => l.key === key) && quantity > 0) {
        return { ok: false, reason: "unavailable", message: "That's no longer in your cart." };
      }
      await saveCartLines(supabase, userId, setLineQuantity(stored, key, quantity));
    }
  } catch (err) {
    console.error("setCartQuantity failed", err);
    return FAILED;
  }

  refresh();
  return { ok: true };
}

/**
 * Add a "build your own" blend to the cart. Only the shop and ingredient ids are kept; the server
 * re-checks the rules and prices it from the shop's ingredients every time the cart is read, and
 * place_order does so again for real.
 */
export async function addBlendToCart(input: {
  vendorId: string;
  ingredientIds: string[];
  noSugar: boolean;
  quantity: number;
  startNewCart?: boolean;
}): Promise<CartActionResult> {
  const access = await checkAccess("customer");
  if (!access.ok) return SIGN_IN;
  const { vendorId, ingredientIds, noSugar, quantity, startNewCart = false } = input ?? {};
  const blend = normaliseBlend({
    vendor_id: vendorId,
    ingredient_ids: Array.isArray(ingredientIds) ? ingredientIds.slice(0, BLEND_MAX_INGREDIENTS + 1) : [],
    no_sugar: noSugar === true,
  });
  if (!blend || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return { ok: false, reason: "error", message: "Pick a base and at least one fruit." };
  }

  try {
    const supabase = await createClient();
    const userId = access.session.userId;
    // Check the blend the same way the cart will: if it doesn't resolve, it can't be added.
    const [resolved] = await resolveLines(supabase, [{ blend, quantity }]);
    if (!resolved) return { ok: false, reason: "unavailable", message: "Something you picked just ran out. Please check your blend." };
    const current = await resolveLines(supabase, await readCartLines(supabase, userId));
    const other = current.find((l) => l.kitchen.type !== "fruit_and_blend" || l.kitchen.id !== blend.vendor_id);
    if (other && !startNewCart) return { ok: false, reason: "other-kitchen", kitchenName: other.kitchen.name };
    await saveCartLines(supabase, userId, addBlendLine(other ? [] : current.map(toStored), blend, quantity));
  } catch (err) {
    console.error("addBlendToCart failed", err);
    return FAILED;
  }

  refresh();
  return { ok: true };
}
