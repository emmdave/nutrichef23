import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { chefDisplayName } from "@/lib/marketplace/format";
import type { StorefrontCart } from "@/lib/marketplace/types";
import { blendDetail, blendTotals, checkStoredBlend, type BlendIngredient, type IngredientKind } from "@/lib/fruit-and-blend/core";
import { isBlendLine, lineKey, parseCart, type BlendChoice, type CartLine } from "./core";

type Client = SupabaseClient<Database>;

export type Kitchen = { type: "chef" | "fruit_and_blend"; id: string; name: string };
export type ResolvedLine = {
  /** lineKey: the dish id, or the blend's key. */
  key: string;
  quantity: number;
  /** null for a custom blend. */
  menu_item_id: string | null;
  blend: BlendChoice | null;
  name: string;
  /** "Mango, banana, oats" for a custom blend. */
  detail: string | null;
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

/** What to store for a resolved line. */
export function toStored(line: Pick<ResolvedLine, "menu_item_id" | "blend" | "quantity">): CartLine {
  return line.blend ? { blend: line.blend, quantity: line.quantity } : { menu_item_id: line.menu_item_id as string, quantity: line.quantity };
}

/**
 * Look up each line. Lines whose dish was removed, switched off, ran out of an ingredient, or whose
 * chef/shop is no longer verified are dropped, so a stale cart never blocks the customer. Custom
 * blends are re-checked against the shop's ingredients and priced from them.
 */
export async function resolveLines(supabase: Client, lines: CartLine[]): Promise<ResolvedLine[]> {
  if (!lines.length) return [];
  const itemIds = lines.flatMap((l) => (isBlendLine(l) ? [] : [l.menu_item_id]));
  const blendShops = [...new Set(lines.flatMap((l) => (isBlendLine(l) ? [l.blend.vendor_id] : [])))];

  const [items, shops, ingredients] = await Promise.all([
    itemIds.length
      ? supabase
          .from("menu_items")
          .select(
            "id, name, price, calories, is_available, ingredients_short, stock_quantity, chef_profiles(id, full_name, verification_status), vendor_profiles(id, business_name, verification_status)",
          )
          .in("id", itemIds)
      : Promise.resolve({ data: [], error: null }),
    blendShops.length
      ? supabase.from("vendor_profiles").select("id, business_name, verification_status, custom_blend_price").in("id", blendShops)
      : Promise.resolve({ data: [], error: null }),
    blendShops.length
      ? supabase
          .from("vendor_ingredients")
          .select("id, vendor_profile_id, name, kind, extra_price, calories, stock, portion, in_build_your_own")
          .in("vendor_profile_id", blendShops)
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [items, shops, ingredients]) if (r.error) throw new Error(`Could not load cart: ${r.error.message}`);

  const itemById = new Map((items.data ?? []).map((row) => [row.id, row]));
  const shopById = new Map((shops.data ?? []).map((row) => [row.id, row]));
  const ingredientsByShop = new Map<string, (BlendIngredient & { kind: IngredientKind })[]>();
  for (const i of ingredients.data ?? []) {
    const list = ingredientsByShop.get(i.vendor_profile_id) ?? [];
    list.push({
      id: i.id,
      name: i.name,
      kind: i.kind as IngredientKind,
      extraPrice: Number(i.extra_price),
      calories: i.calories === null ? null : Number(i.calories),
      inStock: Number(i.stock) >= Number(i.portion),
      inBuildYourOwn: i.in_build_your_own,
    });
    ingredientsByShop.set(i.vendor_profile_id, list);
  }

  const out: ResolvedLine[] = [];
  for (const line of lines) {
    if (isBlendLine(line)) {
      const shop = shopById.get(line.blend.vendor_id);
      if (!shop || shop.verification_status !== "verified" || shop.custom_blend_price === null) continue;
      const list = ingredientsByShop.get(shop.id) ?? [];
      const check = checkStoredBlend(line.blend.ingredient_ids, list);
      if (!check.ok) continue;
      const totals = blendTotals(check.pick, list, Number(shop.custom_blend_price));
      const picked = line.blend.ingredient_ids.map((id) => list.find((i) => i.id === id)!);
      out.push({
        key: lineKey(line),
        quantity: line.quantity,
        menu_item_id: null,
        blend: line.blend,
        name: "Custom blend",
        detail: blendDetail(picked, line.blend.no_sugar),
        price: totals.price,
        calories: totals.calories || null,
        stock: null,
        kitchen: { type: "fruit_and_blend", id: shop.id, name: shop.business_name },
      });
      continue;
    }
    const row = itemById.get(line.menu_item_id);
    if (!row || !row.is_available || row.ingredients_short || row.stock_quantity === 0) continue;
    const chef = row.chef_profiles;
    const vendor = row.vendor_profiles;
    let kitchen: Kitchen | null = null;
    if (chef?.verification_status === "verified") kitchen = { type: "chef", id: chef.id, name: chefDisplayName(chef.full_name) };
    else if (vendor?.verification_status === "verified") kitchen = { type: "fruit_and_blend", id: vendor.id, name: vendor.business_name };
    if (!kitchen) continue;
    out.push({
      key: line.menu_item_id,
      quantity: line.quantity,
      menu_item_id: line.menu_item_id,
      blend: null,
      name: row.name,
      detail: null,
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

/**
 * What a storefront needs: this kitchen's dish quantities (plus custom blends as `extra`), or the
 * other kitchen in the cart.
 */
export function storefrontCart(cart: Cart, kitchenId: string, type: Kitchen["type"] = "chef"): StorefrontCart {
  if (cart.kitchen && !(cart.kitchen.type === type && cart.kitchen.id === kitchenId)) {
    return { quantities: {}, otherKitchen: cart.kitchen.name };
  }
  const blends = cart.lines.filter((l) => l.blend);
  return {
    quantities: Object.fromEntries(cart.lines.filter((l) => l.menu_item_id).map((l) => [l.menu_item_id as string, l.quantity])),
    otherKitchen: null,
    extra: blends.length
      ? { count: blends.reduce((n, l) => n + l.quantity, 0), subtotal: blends.reduce((n, l) => n + l.quantity * l.price, 0) }
      : undefined,
  };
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
