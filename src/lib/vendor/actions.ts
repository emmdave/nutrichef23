"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { actionMessage, isKnownActionError, validateDish, validateHours, type DishErrors } from "@/lib/chef/core";
import { parseRecipe, validateCustomPrice, validateIngredient, type IngredientErrors } from "@/lib/fruit-and-blend/core";
import { createClient } from "@/lib/supabase/server";
import { getVendorShop, listIngredients } from "./server";

// Every action checks on the server that the caller holds the Fruit & Blend role, then acts as
// them, so row-level security and the database functions decide what they may touch.

export type ActionResult = { ok: true } | { ok: false; message: string };

async function vendor() {
  const access = await checkAccess("fruit_and_blend");
  return access.ok ? access.session : null;
}

async function rpcResult(name: string, error: { message: string; code?: string } | null): Promise<ActionResult> {
  if (error) {
    if (!isKnownActionError(error.message)) console.error(`${name} failed`, error.code);
    refresh();
    return { ok: false, message: actionMessage(error.message) };
  }
  refresh();
  return { ok: true };
}

/** Accept or decline a new order. Declining puts the ingredients back. */
export async function respondToVendorOrder(orderId: string, accept: boolean, reason?: string): Promise<ActionResult> {
  if (!(await vendor())) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(orderId)) return { ok: false, message: actionMessage("order_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("vendor_respond_to_order", {
    p_order_id: orderId,
    p_accept: accept,
    p_reason: typeof reason === "string" ? reason.slice(0, 200) : undefined,
  });
  return rpcResult("vendor_respond_to_order", error);
}

/** Blended and packed: find a rider. */
export async function markVendorReady(orderId: string): Promise<ActionResult> {
  if (!(await vendor())) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(orderId)) return { ok: false, message: actionMessage("order_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("vendor_mark_ready", { p_order_id: orderId });
  return rpcResult("vendor_mark_ready", error);
}

/** Open / closed. */
export async function setShopOpen(open: boolean): Promise<ActionResult> {
  const session = await vendor();
  if (!session) return { ok: false, message: actionMessage("not_signed_in") };
  const supabase = await createClient();
  const { error } = await supabase.from("vendor_profiles").update({ is_online: Boolean(open) }).eq("user_id", session.userId);
  if (error) {
    console.error("setShopOpen", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}

/** − / + on the stock screen. Relative, so it never overwrites what an order just took. */
export async function adjustStock(ingredientId: string, delta: number): Promise<{ ok: true; stock: number } | { ok: false; message: string }> {
  if (!(await vendor())) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(ingredientId) || typeof delta !== "number" || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000) {
    return { ok: false, message: actionMessage("bad_amount") };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vendor_adjust_stock", { p_ingredient_id: ingredientId, p_delta: delta });
  if (error) {
    if (!isKnownActionError(error.message)) console.error("vendor_adjust_stock failed", error.code);
    return { ok: false, message: actionMessage(error.message) };
  }
  refresh();
  return { ok: true, stock: Number(data) };
}

/** Product on/off switch ("Sold out today" when off). */
export async function setProductAvailable(productId: string, available: boolean): Promise<ActionResult> {
  const session = await vendor();
  if (!session) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(productId)) return { ok: false, message: "That product isn't in your shop." };
  const shop = await getVendorShop(session.userId);
  if (!shop) return { ok: false, message: "Your shop isn't set up yet." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").update({ is_available: Boolean(available) }).eq("id", productId).eq("vendor_profile_id", shop.id).select("id");
  if (error || !data?.length) {
    if (error) console.error("setProductAvailable", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}

function formValues(form: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) values[k] = v.slice(0, 600);
  return values;
}

// Ingredients -----------------------------------------------------------------------------------------

export type IngredientFormState = { message: string | null; errors: IngredientErrors; values: Record<string, string> };

export async function saveIngredient(ingredientId: string | null, _prev: IngredientFormState, form: FormData): Promise<IngredientFormState> {
  const values = formValues(form);
  const session = await vendor();
  if (!session) return { message: "Please sign in again.", errors: {}, values };
  const shop = await getVendorShop(session.userId);
  if (!shop) return { message: "Your shop isn't set up yet.", errors: {}, values };
  const { value, errors } = validateIngredient(values);
  if (!value) return { message: null, errors, values };

  const supabase = await createClient();
  if (ingredientId) {
    if (!isUuid(ingredientId)) return { message: "That ingredient isn't in your shop.", errors: {}, values };
    const { data, error } = await supabase.from("vendor_ingredients").update(value).eq("id", ingredientId).eq("vendor_profile_id", shop.id).select("id");
    if (error || !data?.length) {
      if (error?.code === "23505") return { message: null, errors: { name: "You already have an ingredient with this name." }, values };
      if (error) console.error("saveIngredient update", error.code);
      return { message: "Couldn't save the ingredient. Please try again.", errors: {}, values };
    }
  } else {
    const { error } = await supabase.from("vendor_ingredients").insert({ ...value, vendor_profile_id: shop.id });
    if (error) {
      if (error.code === "23505") return { message: null, errors: { name: "You already have an ingredient with this name." }, values };
      console.error("saveIngredient insert", error.code);
      return { message: "Couldn't add the ingredient. Please try again.", errors: {}, values };
    }
  }
  redirect("/vendor/products");
}

export async function deleteIngredient(ingredientId: string): Promise<void> {
  const session = await vendor();
  if (!session || !isUuid(ingredientId)) redirect("/vendor/products");
  const shop = await getVendorShop(session.userId);
  if (shop) {
    const supabase = await createClient();
    const { error } = await supabase.from("vendor_ingredients").delete().eq("id", ingredientId).eq("vendor_profile_id", shop.id);
    if (error) console.error("deleteIngredient", error.code);
  }
  redirect("/vendor/products");
}

// Products (blends and bowls) ----------------------------------------------------------------------------

export type ProductFormState = { message: string | null; errors: DishErrors & { recipe?: string }; values: Record<string, string> };

/** Add a product (no id) or save one, with the ingredients one of it uses. */
export async function saveProduct(productId: string | null, _prev: ProductFormState, form: FormData): Promise<ProductFormState> {
  const values = formValues(form);
  const session = await vendor();
  if (!session) return { message: "Please sign in again.", errors: {}, values };
  const shop = await getVendorShop(session.userId);
  if (!shop) return { message: "Your shop isn't set up yet.", errors: {}, values };

  // Blends are counted by their ingredients, so there is no "how many today" here.
  const { value, errors } = validateDish({ ...values, stock_quantity: "" });
  const ingredients = await listIngredients(shop.id);
  const { recipe, error: recipeError } = parseRecipe(values, ingredients.map((i) => i.id));
  if (!value || recipeError) return { message: null, errors: { ...errors, ...(recipeError ? { recipe: recipeError } : {}) }, values };
  const row = { ...value, name: value.name, description: value.description };

  const supabase = await createClient();
  let id = productId;
  if (productId) {
    if (!isUuid(productId)) return { message: "That product isn't in your shop.", errors: {}, values };
    const { data, error } = await supabase.from("menu_items").update(row).eq("id", productId).eq("vendor_profile_id", shop.id).select("id");
    if (error || !data?.length) {
      if (error) console.error("saveProduct update", error.code);
      return { message: "Couldn't save the product. Please try again.", errors: {}, values };
    }
  } else {
    const { data, error } = await supabase.from("menu_items").insert({ ...row, vendor_profile_id: shop.id }).select("id").single();
    if (error || !data) {
      if (error) console.error("saveProduct insert", error.code);
      return { message: "Couldn't add the product. Please try again.", errors: {}, values };
    }
    id = data.id;
  }

  const keep = recipe.map((r) => r.ingredient_id);
  let del = supabase.from("menu_item_ingredients").delete().eq("menu_item_id", id as string);
  if (keep.length) del = del.not("ingredient_id", "in", `(${keep.join(",")})`);
  const { error: delError } = await del;
  const { error: upError } = recipe.length
    ? await supabase.from("menu_item_ingredients").upsert(recipe.map((r) => ({ menu_item_id: id as string, ...r })), { onConflict: "menu_item_id,ingredient_id" })
    : { error: null };
  if (delError || upError) {
    console.error("saveProduct recipe", delError?.code ?? upError?.code);
    return { message: "The product was saved but its ingredients weren't. Please try again.", errors: {}, values };
  }
  redirect("/vendor/products?tab=blends");
}

export async function deleteProduct(productId: string): Promise<void> {
  const session = await vendor();
  if (!session || !isUuid(productId)) redirect("/vendor/products?tab=blends");
  const shop = await getVendorShop(session.userId);
  if (shop) {
    const supabase = await createClient();
    const { error } = await supabase.from("menu_items").delete().eq("id", productId).eq("vendor_profile_id", shop.id);
    if (error) console.error("deleteProduct", error.code);
  }
  redirect("/vendor/products?tab=blends");
}

// Build your own and opening hours -------------------------------------------------------------------------

export type SettingsFormState = { message: string | null; error: string | null };

/** The build-your-own base price ("" turns it off) and prep time. */
export async function saveBuildYourOwn(_prev: SettingsFormState, form: FormData): Promise<SettingsFormState> {
  const session = await vendor();
  if (!session) return { message: "Please sign in again.", error: null };
  const { value, error } = validateCustomPrice(String(form.get("custom_blend_price") ?? ""));
  if (error) return { message: null, error };
  const supabase = await createClient();
  const { error: dbError } = await supabase.from("vendor_profiles").update({ custom_blend_price: value }).eq("user_id", session.userId);
  if (dbError) {
    console.error("saveBuildYourOwn", dbError.code);
    return { message: "Couldn't save. Please try again.", error: null };
  }
  redirect("/vendor/products?tab=blends");
}

export type HoursFormState = { message: string | null; saved: boolean };

/** Opening and closing time (every day; the shop's open switch still decides on the day). */
export async function saveShopHours(_prev: HoursFormState, form: FormData): Promise<HoursFormState> {
  const session = await vendor();
  if (!session) return { message: "Please sign in again.", saved: false };
  const opensAt = String(form.get("opens_at") ?? "");
  const closesAt = String(form.get("closes_at") ?? "");
  const cleared = !opensAt && !closesAt;
  const { value, error } = validateHours({ days: cleared ? [] : ["mon"], opensAt, closesAt });
  if (!value) return { message: error, saved: false };
  const supabase = await createClient();
  const { error: dbError } = await supabase
    .from("vendor_profiles")
    .update({ opening_time: value.opens_at, closing_time: value.closes_at })
    .eq("user_id", session.userId);
  if (dbError) {
    console.error("saveShopHours", dbError.code);
    return { message: "Couldn't save your hours. Please try again.", saved: false };
  }
  redirect("/vendor/account");
}
