import "server-only";
import { createClient } from "@/lib/supabase/server";
import { chefDisplayName } from "@/lib/marketplace/format";
import { listDietitians, type DietitianSummary } from "@/lib/consultations/server";
import { clashesWithAvoided, readPlanDays, type PlanCandidate, type PlanDay, type ScanItem } from "./core";

// Reads for Nutri screens. Everything is read as the signed-in person, so row-level security keeps
// it to their own chat, scans and plans.

export type NutriStatus = { enabled: boolean; limit: number; used: number };

export async function getNutriStatus(): Promise<NutriStatus> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("nutri_status");
  if (error) throw new Error(`Could not load Nutri status: ${error.message}`);
  const row = data?.[0];
  return { enabled: row?.enabled ?? false, limit: row?.daily_limit ?? 0, used: row?.used ?? 0 };
}

export type NutriMessage = {
  id: string;
  role: "user" | "assistant";
  kind: "text" | "scan" | "plan";
  content: string;
  /** Nutri's answer without the tips (the tips are in `tips`). */
  reply: string;
  tips: string[];
  referToDietitian: boolean;
  urgent: boolean;
  /** Scan or plan this message is about. */
  linkId: string | null;
  createdAt: string;
};

/** The latest chat messages, oldest first. */
export async function listNutriMessages(userId: string, limit = 40): Promise<NutriMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assistant_messages")
    .select("id, role, kind, content, data, referred_to_dietitian, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load Nutri chat: ${error.message}`);
  return data.reverse().map((m) => {
    const d = (m.data && typeof m.data === "object" && !Array.isArray(m.data) ? m.data : {}) as Record<string, unknown>;
    return {
      id: m.id,
      role: m.role === "assistant" ? "assistant" : "user",
      kind: m.kind === "scan" || m.kind === "plan" ? m.kind : "text",
      content: m.content,
      reply: typeof d.reply === "string" ? d.reply : m.content,
      tips: Array.isArray(d.tips) ? d.tips.filter((t): t is string => typeof t === "string") : [],
      referToDietitian: m.referred_to_dietitian,
      urgent: d.urgent === true,
      linkId: typeof d.link_id === "string" ? d.link_id : null,
      createdAt: m.created_at,
    };
  });
}

export type FoodScan = {
  id: string;
  description: string | null;
  items: ScanItem[];
  totalCalories: number;
  confidence: "low" | "medium" | "high";
  tip: string | null;
  edited: boolean;
  loggedAt: string | null;
  createdAt: string;
};

const SCAN_COLUMNS = "id, description, items, total_calories, confidence, tip, status, logged_at, created_at";

type ScanRow = {
  id: string;
  description: string | null;
  items: unknown;
  total_calories: number | null;
  confidence: string | null;
  tip: string | null;
  status: string;
  logged_at: string | null;
  created_at: string;
};

function toScan(row: ScanRow): FoodScan {
  return {
    id: row.id,
    description: row.description,
    items: Array.isArray(row.items) ? (row.items as ScanItem[]) : [],
    totalCalories: Number(row.total_calories ?? 0),
    confidence: row.confidence === "high" || row.confidence === "medium" ? row.confidence : "low",
    tip: row.tip,
    edited: row.status === "manual",
    loggedAt: row.logged_at,
    createdAt: row.created_at,
  };
}

export async function getScan(userId: string, id: string): Promise<FoodScan | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("food_scans").select(SCAN_COLUMNS).eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load scan: ${error.message}`);
  return data ? toScan(data as ScanRow) : null;
}

/** Recent scans, newest first (logged or not). */
export async function listScans(userId: string, limit = 20): Promise<FoodScan[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_scans")
    .select(SCAN_COLUMNS)
    .eq("user_id", userId)
    .neq("status", "failed")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load scans: ${error.message}`);
  return (data as ScanRow[]).map(toScan);
}

/** Calories logged today (Lagos day). */
export function loggedToday(scans: readonly FoodScan[], now: Date): number {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);
  const today = day(now);
  return scans.filter((s) => s.loggedAt && day(new Date(s.loggedAt)) === today).reduce((t, s) => t + s.totalCalories, 0);
}

export type NutriPlan = { id: string; title: string; intro: string | null; days: PlanDay[]; createdAt: string };

/** The newest active plan Nutri made for this person. */
export async function getLatestPlan(userId: string): Promise<NutriPlan | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plans")
    .select("id, title, notes, days, created_at")
    .eq("user_id", userId)
    .eq("source", "ai")
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load meal plan: ${error.message}`);
  if (!data) return null;
  return { id: data.id, title: data.title, intro: data.notes, days: readPlanDays(data.days), createdAt: data.created_at };
}

/** Dishes Nutri may plan with: available, from verified chefs and vendors, nothing the person avoids. */
export async function listPlanCandidates(avoided: readonly string[], limit = 150): Promise<PlanCandidate[]> {
  const supabase = await createClient();
  const cols = "id, name, description, price, calories, protein, category, ingredients, dietary_info";
  const [chefs, vendors] = await Promise.all([
    supabase
      .from("menu_items")
      .select(`${cols}, chef_profiles!inner(id, full_name, verification_status)`)
      .eq("chef_profiles.verification_status", "verified")
      .eq("is_available", true)
      .or("stock_quantity.is.null,stock_quantity.gt.0")
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("menu_items")
      .select(`${cols}, vendor_profiles!inner(id, business_name, verification_status)`)
      .eq("vendor_profiles.verification_status", "verified")
      .eq("is_available", true)
      .or("stock_quantity.is.null,stock_quantity.gt.0")
      .order("created_at", { ascending: false })
      .limit(Math.round(limit / 3)),
  ]);
  if (chefs.error) throw new Error(`Could not load dishes: ${chefs.error.message}`);
  if (vendors.error) throw new Error(`Could not load blends: ${vendors.error.message}`);
  const about = (r: { description: string | null; ingredients: string[]; dietary_info: string | null }) =>
    [r.description, r.ingredients.join(", "), r.dietary_info].filter(Boolean).join(". ").replace(/\s+/g, " ").slice(0, 160);
  const all: PlanCandidate[] = [
    ...chefs.data.map((r) => ({
      id: r.id,
      name: r.name,
      kitchen: chefDisplayName(r.chef_profiles.full_name),
      kitchenId: r.chef_profiles.id,
      kitchenKind: "chef" as const,
      calories: r.calories == null ? null : Number(r.calories),
      protein: r.protein == null ? null : Number(r.protein),
      price: Number(r.price),
      category: r.category,
      about: about(r),
    })),
    ...vendors.data.map((r) => ({
      id: r.id,
      name: r.name,
      kitchen: r.vendor_profiles.business_name,
      kitchenId: r.vendor_profiles.id,
      kitchenKind: "fruit_and_blend" as const,
      calories: r.calories == null ? null : Number(r.calories),
      protein: r.protein == null ? null : Number(r.protein),
      price: Number(r.price),
      category: r.category,
      about: about(r),
    })),
  ];
  return all.filter((c) => !clashesWithAvoided(`${c.name} ${c.about}`, avoided));
}

/** The dietitian to suggest on a referral card: one taking bookings, matched to the goal if possible. */
export async function suggestDietitian(goal: string | null): Promise<DietitianSummary | null> {
  const matched = goal ? await listDietitians({ goal }) : [];
  const list = matched.length ? matched : await listDietitians();
  return list.find((d) => d.acceptingBookings && d.fee !== null) ?? null;
}
