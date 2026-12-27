import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { chefDisplayName, cuisineLine, deliveryEstimate, formatRating } from "./format";
import type { ChefDetails, ChefSummary, DishResult, MenuItem, Review } from "./types";

// Customer-facing reads. Every query asks for verified listings explicitly: the database
// already hides unverified chefs from customers, but a chef or admin browsing the customer app
// can read more rows (their own, or all), and they must see what customers see.

type ChefRow = Pick<
  Database["public"]["Tables"]["chef_profiles"]["Row"],
  | "id" | "full_name" | "kitchen_name" | "bio" | "cuisine" | "city" | "service_areas" | "specialties"
  | "years_experience" | "image_url" | "cover_url" | "prep_time_mins" | "is_online" | "rating" | "review_count"
>;
type MenuRow = Pick<
  Database["public"]["Tables"]["menu_items"]["Row"],
  "id" | "name" | "description" | "price" | "calories" | "category" | "image_url" | "is_available" | "stock_quantity"
>;

const CHEF_COLUMNS =
  "id, full_name, kitchen_name, bio, cuisine, city, service_areas, specialties, years_experience, image_url, cover_url, prep_time_mins, is_online, rating, review_count";
const MENU_COLUMNS = "id, name, description, price, calories, category, image_url, is_available, stock_quantity";

function toChefDetails(row: ChefRow): ChefDetails {
  return {
    id: row.id,
    name: chefDisplayName(row.full_name),
    kitchenName: row.kitchen_name,
    cuisine: cuisineLine(row.cuisine, row.specialties),
    area: row.service_areas[0] ?? row.city,
    imageUrl: row.image_url ?? row.cover_url,
    coverUrl: row.cover_url ?? row.image_url,
    rating: formatRating(row.rating, row.review_count),
    reviewCount: row.review_count,
    isOpen: row.is_online,
    etaMins: deliveryEstimate(row.prep_time_mins),
    bio: row.bio,
    city: row.city,
    serviceAreas: row.service_areas,
    specialties: row.specialties,
    yearsExperience: row.years_experience,
    prepMins: row.prep_time_mins,
  };
}

function toMenuItem(row: MenuRow): MenuItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    calories: row.calories === null ? null : Number(row.calories),
    category: row.category,
    imageUrl: row.image_url,
    available: row.is_available && row.stock_quantity !== 0,
  };
}

/** Verified chefs, open ones first, then best rated. `q` must already be cleaned with cleanSearch. */
export async function listChefs({ q = "", cuisine, limit = 30 }: { q?: string; cuisine?: string; limit?: number } = {}): Promise<ChefSummary[]> {
  const supabase = await createClient();
  let query = supabase
    .from("chef_profiles")
    .select(CHEF_COLUMNS)
    .eq("verification_status", "verified")
    .order("is_online", { ascending: false })
    .order("rating", { ascending: false, nullsFirst: false })
    .order("review_count", { ascending: false })
    .limit(limit);
  if (q) query = query.or(`full_name.ilike.%${q}%,kitchen_name.ilike.%${q}%,cuisine.ilike.%${q}%`);
  if (cuisine) query = query.ilike("cuisine", cuisine.replace(/[%_\\]/g, ""));
  const { data, error } = await query;
  if (error) throw new Error(`Could not load chefs: ${error.message}`);
  return data.map(toChefDetails);
}

/** Cuisines of verified chefs, for the Explore filter chips. */
export async function listCuisines(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chef_profiles")
    .select("cuisine")
    .eq("verification_status", "verified")
    .not("cuisine", "is", null)
    .limit(500);
  if (error) throw new Error(`Could not load cuisines: ${error.message}`);
  const seen = new Map<string, string>();
  for (const { cuisine } of data) {
    const c = cuisine?.trim();
    if (c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b)).slice(0, 12);
}

/** Available dishes from verified chefs; newest first when there is no search. */
export async function searchDishes({ q = "", limit = 30 }: { q?: string; limit?: number } = {}): Promise<DishResult[]> {
  const supabase = await createClient();
  let query = supabase
    .from("menu_items")
    .select(`${MENU_COLUMNS}, chef_profiles!inner(id, full_name, verification_status)`)
    .eq("chef_profiles.verification_status", "verified")
    .eq("is_available", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (q) query = query.or(`name.ilike.%${q}%,description.ilike.%${q}%,category.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load dishes: ${error.message}`);
  return data.map((row) => ({
    ...toMenuItem(row),
    chefId: row.chef_profiles.id,
    chefName: chefDisplayName(row.chef_profiles.full_name),
  }));
}

/** One verified chef with their menu, or null when there is no such verified chef. */
export async function getStorefront(chefId: string): Promise<{ chef: ChefDetails; menu: MenuItem[] } | null> {
  const supabase = await createClient();
  const { data: chef, error } = await supabase
    .from("chef_profiles")
    .select(CHEF_COLUMNS)
    .eq("id", chefId)
    .eq("verification_status", "verified")
    .maybeSingle();
  if (error) throw new Error(`Could not load chef: ${error.message}`);
  if (!chef) return null;

  const { data: menu, error: menuError } = await supabase
    .from("menu_items")
    .select(MENU_COLUMNS)
    .eq("chef_profile_id", chefId)
    .order("is_available", { ascending: false })
    .order("category", { ascending: true, nullsFirst: false })
    .order("name")
    .limit(200);
  if (menuError) throw new Error(`Could not load menu: ${menuError.message}`);
  return { chef: toChefDetails(chef), menu: menu.map(toMenuItem) };
}

/** Latest reviews of a chef. Reviewer names are not shown. */
export async function listReviews(chefId: string, limit = 20): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chef_reviews")
    .select("id, rating, comment, created_at")
    .eq("chef_profile_id", chefId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load reviews: ${error.message}`);
  return data.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.created_at }));
}

/** Starting delivery fee (the fee grows with distance past the included kilometres). */
export async function getDeliveryFrom(): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("dispatch_config").select("delivery_base_fee, min_delivery_fee").maybeSingle();
  if (error || !data) return null;
  return Math.max(Number(data.delivery_base_fee), Number(data.min_delivery_fee));
}

/** The customer's default delivery address as a short line ("Lekki Phase 1, Lagos"), or null. */
export async function getDeliverTo(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("addresses")
    .select("label, full_address, city")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const area = data.full_address.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  const place = area ?? data.label;
  const city = data.city && data.city.toLowerCase() !== place?.toLowerCase() ? data.city : null;
  return [place, city].filter(Boolean).join(", ") || data.full_address;
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("read", false);
  return count ?? 0;
}
