import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { IngredientKind } from "@/lib/fruit-and-blend/core";

// The vendor dashboard reads as the signed-in vendor, so row-level security keeps it to their own
// shop, products and stock. Orders, earnings and documents reuse src/lib/chef/server.ts with
// kind "fruit_and_blend".

export type VendorShop = {
  id: string;
  name: string;
  area: string | null;
  isOnline: boolean;
  verification: "pending" | "verified" | "rejected" | "expired" | "suspended";
  customBlendPrice: number | null;
  prepTimeMins: number | null;
  openingTime: string | null;
  closingTime: string | null;
  rating: number | null;
};

export async function getVendorShop(userId: string): Promise<VendorShop | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendor_profiles")
    .select("id, business_name, city, is_online, verification_status, custom_blend_price, prep_time_mins, opening_time, closing_time, rating")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load your shop: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    name: data.business_name,
    area: data.city,
    isOnline: data.is_online,
    verification: data.verification_status,
    customBlendPrice: data.custom_blend_price === null ? null : Number(data.custom_blend_price),
    prepTimeMins: data.prep_time_mins,
    openingTime: data.opening_time,
    closingTime: data.closing_time,
    rating: data.rating === null ? null : Number(data.rating),
  };
}

export type Ingredient = {
  id: string;
  name: string;
  unit: string;
  stock: number;
  lowAt: number;
  fullAt: number;
  kind: IngredientKind;
  inBuildYourOwn: boolean;
  portion: number;
  extraPrice: number;
  calories: number | null;
  /** Names of the products that use it. */
  usedBy: string[];
};

export type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  calories: number | null;
  prepMinutes: number | null;
  isAvailable: boolean;
  /** Hidden from customers because an ingredient ran short. */
  short: boolean;
  recipe: { ingredientId: string; name: string; amount: number }[];
};

export async function listIngredients(shopId: string): Promise<Ingredient[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendor_ingredients")
    .select("id, name, unit, stock, low_at, full_at, kind, in_build_your_own, portion, extra_price, calories, menu_item_ingredients(menu_items(name))")
    .eq("vendor_profile_id", shopId)
    .order("name")
    .limit(300);
  if (error) throw new Error(`Could not load your stock: ${error.message}`);
  return (data ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    stock: Number(i.stock),
    lowAt: Number(i.low_at),
    fullAt: Number(i.full_at),
    kind: i.kind as IngredientKind,
    inBuildYourOwn: i.in_build_your_own,
    portion: Number(i.portion),
    extraPrice: Number(i.extra_price),
    calories: i.calories === null ? null : Number(i.calories),
    usedBy: (i.menu_item_ingredients ?? []).map((l) => l.menu_items?.name).filter((n): n is string => Boolean(n)),
  }));
}

const PRODUCT_COLUMNS =
  "id, name, description, price, category, calories, prep_minutes, is_available, ingredients_short, menu_item_ingredients(amount, ingredient_id, vendor_ingredients(name))";

type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  calories: number | null;
  prep_minutes: number | null;
  is_available: boolean;
  ingredients_short: boolean;
  menu_item_ingredients: { amount: number; ingredient_id: string; vendor_ingredients: { name: string } | null }[];
};

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    category: row.category,
    calories: row.calories === null ? null : Number(row.calories),
    prepMinutes: row.prep_minutes,
    isAvailable: row.is_available,
    short: row.ingredients_short,
    recipe: (row.menu_item_ingredients ?? []).map((l) => ({ ingredientId: l.ingredient_id, name: l.vendor_ingredients?.name ?? "", amount: Number(l.amount) })),
  };
}

export async function listProducts(shopId: string): Promise<Product[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").select(PRODUCT_COLUMNS).eq("vendor_profile_id", shopId).order("created_at").limit(200);
  if (error) throw new Error(`Could not load your products: ${error.message}`);
  return ((data ?? []) as unknown as ProductRow[]).map(toProduct);
}

export async function getProduct(shopId: string, productId: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").select(PRODUCT_COLUMNS).eq("vendor_profile_id", shopId).eq("id", productId).maybeSingle();
  if (error) throw new Error(`Could not load the product: ${error.message}`);
  return data ? toProduct(data as unknown as ProductRow) : null;
}

export async function getIngredient(shopId: string, ingredientId: string): Promise<Ingredient | null> {
  const all = await listIngredients(shopId);
  return all.find((i) => i.id === ingredientId) ?? null;
}
