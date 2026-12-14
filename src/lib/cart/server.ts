import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { chefDisplayName } from "@/lib/marketplace/format";
import type { StorefrontCart } from "@/lib/marketplace/types";
import { parseCart, type CartLine } from "./core";

type Client = SupabaseClient<Database>;

export type Kitchen = { type: "chef" | "fruit_and_blend"; id: string; name: string };
export type ResolvedLine = CartLine & {
  name: string;
  price: number;
  calories: number | null;
  /** Most that can be ordered now: stock left (null = no limit). */
  stock: number | null;
  kitchen: Kitchen;
};
export type Cart = { lines: ResolvedLine[]; kitchen: Kitchen | null; count: number; subtotal: number };

/** The stored lines, as saved. Missing cart = empty. */
export async function readCartLines(supabase: Client, userId: string): Promise<CartLine[]> {
  const { data, error } = await supabase.from("carts").select("items").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load cart: ${error.message}`);
  return parseCart(data?.items);
}

/**
 * Look up each line's dish. Lines whose dish was removed, switched off, or whose chef/vendor is no
 * longer verified are dropped, so a stale cart never blocks the customer.
 */
export async function resolveLines(supabase: Client, lines: CartLine[]): Promise<ResolvedLine[]> {
  if (!lines.length) return [];
  const { data, error } = await supabase
    .from("menu_items")
    .select(
      "id, name, price, calories, is_available, stock_quantity, chef_profiles(id, full_name, verification_status), vendor_profiles(id, business_name, verification_status)",
    )
    .in("id", lines.map((l) => l.menu_item_id));
  if (error) throw new Error(`Could not load cart dishes: ${error.message}`);

  const byId = new Map(data.map((row) => [row.id, row]));
  const out: ResolvedLine[] = [];
  for (const line of lines) {
    const row = byId.get(line.menu_item_id);
    if (!row || !row.is_available || row.stock_quantity === 0) continue;
    const chef = row.chef_profiles;
    const vendor = row.vendor_profiles;
    let kitchen: Kitchen | null = null;
    if (chef?.verification_status === "verified") kitchen = { type: "chef", id: chef.id, name: chefDisplayName(chef.full_name) };
    else if (vendor?.verification_status === "verified") kitchen = { type: "fruit_and_blend", id: vendor.id, name: vendor.business_name };
    if (!kitchen) continue;
    out.push({
      ...line,
      name: row.name,
      price: Number(row.price),
      calories: row.calories === null ? null : Number(row.calories),
      stock: row.stock_quantity,
      kitchen,
    });
  }
  return out;
}

export function summarise(lines: ResolvedLine[]): Cart {
  return {
    lines,
    kitchen: lines[0]?.kitchen ?? null,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: lines.reduce((n, l) => n + l.quantity * l.price, 0),
  };
}

/** The signed-in customer's cart with current prices. */
export async function getCart(userId: string): Promise<Cart> {
  const supabase = await createClient();
  return summarise(await resolveLines(supabase, await readCartLines(supabase, userId)));
}

/** What a chef's storefront shows: this chef's quantities, or the other kitchen in the cart. */
export function storefrontCart(cart: Cart, chefId: string): StorefrontCart {
  if (cart.kitchen && !(cart.kitchen.type === "chef" && cart.kitchen.id === chefId)) {
    return { quantities: {}, otherKitchen: cart.kitchen.name };
  }
  return { quantities: Object.fromEntries(cart.lines.map((l) => [l.menu_item_id, l.quantity])), otherKitchen: null };
}

/**
 * Save the cart. Only the items column may be written from the browser role, and user_id fills
 * itself from the sign-in, so this updates the row and creates it the first time.
 */
export async function saveCartLines(supabase: Client, userId: string, lines: CartLine[]): Promise<void> {
  const { data, error } = await supabase.from("carts").update({ items: lines }).eq("user_id", userId).select("user_id");
  if (error) throw new Error(`Could not save cart: ${error.message}`);
  if (data.length) return;
  const { error: insertError } = await supabase.from("carts").insert({ items: lines });
  if (insertError) throw new Error(`Could not save cart: ${insertError.message}`);
}
