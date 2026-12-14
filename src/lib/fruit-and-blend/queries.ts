import "server-only";
import { createClient } from "@/lib/supabase/server";
import { deliveryEstimate, formatRating } from "@/lib/marketplace/format";
import type { MenuItem } from "@/lib/marketplace/types";
import { shopTagline, type BlendIngredient, type IngredientKind } from "./core";

// Customer side of Fruit & Blend. Row-level security only returns verified shops (and their
// products and ingredients) to customers; each query also asks for verified ones explicitly.

export type ShopSummary = {
  id: string;
  name: string;
  /** "Fresh juice · smoothies · fruit bowls · 20 min" */
  tagline: string;
  description: string | null;
  area: string;
  imageUrl: string | null;
  isOpen: boolean;
  rating: string | null;
  reviewCount: number;
  etaMins: number | null;
  buildYourOwn: boolean;
};

export type ShopProduct = MenuItem & { ingredientsText: string | null };

export type Shop = {
  shop: ShopSummary;
  products: ShopProduct[];
  /** Build your own: the base price and what can go in, or null when the shop has it off. */
  builder: { basePrice: number; ingredients: BlendIngredient[] } | null;
};

const SHOP_COLUMNS =
  "id, business_name, business_types, description, city, logo_url, cover_url, is_online, rating, review_count, prep_time_mins, custom_blend_price";

type ShopRow = {
  id: string;
  business_name: string;
  business_types: string[];
  description: string | null;
  city: string;
  logo_url: string | null;
  cover_url: string | null;
  is_online: boolean;
  rating: number | null;
  review_count: number;
  prep_time_mins: number | null;
  custom_blend_price: number | null;
};

function toSummary(row: ShopRow): ShopSummary {
  return {
    id: row.id,
    name: row.business_name,
    tagline: shopTagline(row.business_types, row.prep_time_mins),
    description: row.description,
    area: row.city,
    imageUrl: row.cover_url ?? row.logo_url,
    isOpen: row.is_online,
    rating: formatRating(row.rating === null ? null : Number(row.rating), row.review_count),
    reviewCount: row.review_count,
    etaMins: deliveryEstimate(row.prep_time_mins),
    buildYourOwn: row.custom_blend_price !== null,
  };
}

/** Verified shops, open ones first, then best rated. */
export async function listShops(limit = 30): Promise<ShopSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendor_profiles")
    .select(SHOP_COLUMNS)
    .eq("verification_status", "verified")
    .order("is_online", { ascending: false })
    .order("rating", { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`Could not load shops: ${error.message}`);
  return (data as ShopRow[]).map(toSummary);
}

/** One verified shop with what customers can order, or null when there is no such verified shop. */
export async function getShop(shopId: string): Promise<Shop | null> {
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("vendor_profiles").select(SHOP_COLUMNS).eq("id", shopId).eq("verification_status", "verified").maybeSingle();
  if (error) throw new Error(`Could not load shop: ${error.message}`);
  if (!row) return null;

  const [items, ingredients] = await Promise.all([
    supabase
      .from("menu_items")
      .select("id, name, description, price, calories, category, image_url, is_available, stock_quantity, menu_item_ingredients(vendor_ingredients(name))")
      .eq("vendor_profile_id", shopId)
      // A blend that ran out of an ingredient is hidden until the shop restocks.
      .eq("ingredients_short", false)
      .order("is_available", { ascending: false })
      .order("category", { ascending: true, nullsFirst: false })
      .order("name")
      .limit(200),
    supabase
      .from("vendor_ingredients")
      .select("id, name, kind, extra_price, calories, stock, portion, in_build_your_own")
      .eq("vendor_profile_id", shopId)
      .eq("in_build_your_own", true)
      .neq("kind", "other")
      .order("name")
      .limit(200),
  ]);
  if (items.error) throw new Error(`Could not load products: ${items.error.message}`);
  if (ingredients.error) throw new Error(`Could not load ingredients: ${ingredients.error.message}`);

  const products: ShopProduct[] = (items.data ?? []).map((m) => {
    const names = (m.menu_item_ingredients ?? []).map((l) => l.vendor_ingredients?.name).filter((n): n is string => Boolean(n));
    return {
      id: m.id,
      name: m.name,
      description: m.description,
      price: Number(m.price),
      calories: m.calories === null ? null : Number(m.calories),
      category: m.category,
      imageUrl: m.image_url,
      available: m.is_available && m.stock_quantity !== 0,
      ingredientsText: names.length ? names.join(", ") : null,
    };
  });

  const shop = row as ShopRow;
  return {
    shop: toSummary(shop),
    products,
    builder:
      shop.custom_blend_price === null
        ? null
        : {
            basePrice: Number(shop.custom_blend_price),
            ingredients: (ingredients.data ?? []).map((i) => ({
              id: i.id,
              name: i.name,
              kind: i.kind as IngredientKind,
              extraPrice: Number(i.extra_price),
              calories: i.calories === null ? null : Number(i.calories),
              inStock: Number(i.stock) >= Number(i.portion),
              inBuildYourOwn: i.in_build_your_own,
            })),
          },
  };
}
