import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/lib/tracking/core";
import { parseDocuments } from "@/lib/applications/core";
import {
  TAB_STATUSES,
  startOfLagosDay,
  startOfLagosWeek,
  type DocumentRecord,
  type KitchenTab,
  type LedgerEntry,
  type Withdrawal,
} from "./core";

import type { KitchenKind } from "./core";
export type { KitchenKind };

// Everything here reads as the signed-in chef, so row-level security keeps it to their own kitchen,
// orders, earnings and documents. Callers pass the session's user id; each query also filters on it.

export type Kitchen = {
  id: string;
  name: string;
  ownerName: string;
  area: string | null;
  isOnline: boolean;
  verification: "pending" | "verified" | "rejected" | "expired" | "suspended";
  rating: number | null;
  reviewCount: number;
  prepTimeMins: number | null;
  openingDays: string[];
  opensAt: string | null;
  closesAt: string | null;
};

export async function getKitchen(userId: string): Promise<Kitchen | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chef_profiles")
    .select("id, full_name, kitchen_name, city, service_areas, is_online, verification_status, rating, review_count, prep_time_mins, opening_days, opens_at, closes_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load your kitchen: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    name: data.kitchen_name?.trim() || `${data.full_name.split(/\s+/)[0]}'s Kitchen`,
    ownerName: data.full_name,
    area: data.service_areas[0] ?? data.city ?? null,
    isOnline: data.is_online,
    verification: data.verification_status,
    rating: data.rating === null ? null : Number(data.rating),
    reviewCount: data.review_count,
    prepTimeMins: data.prep_time_mins,
    openingDays: data.opening_days,
    opensAt: data.opens_at,
    closesAt: data.closes_at,
  };
}

// Orders ------------------------------------------------------------------------------------------

export type KitchenOrder = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  isTest: boolean;
  customerFirstName: string | null;
  distanceKm: number | null;
  subtotal: number;
  note: string | null;
  scheduledFor: string | null;
  createdAt: string;
  notifiedAt: string | null;
  acceptedAt: string | null;
  readyBy: string | null;
  updatedAt: string;
  declineReason: string | null;
  items: { id: string; name: string; quantity: number; unitPrice: number; detail: string | null }[];
  riderName: string | null;
};

const ORDER_COLUMNS =
  "id, order_number, status, is_test, recipient_name, distance_km, subtotal, customer_note, scheduled_for, created_at, kitchen_notified_at, accepted_at, ready_by, updated_at, decline_reason, rider_name, order_items (id, name, quantity, unit_price, customizations)";

type OrderRow = {
  id: string;
  order_number: string;
  status: OrderStatus;
  is_test: boolean;
  recipient_name: string | null;
  distance_km: number | null;
  subtotal: number;
  customer_note: string | null;
  scheduled_for: string | null;
  created_at: string;
  kitchen_notified_at: string | null;
  accepted_at: string | null;
  ready_by: string | null;
  updated_at: string;
  decline_reason: string | null;
  rider_name: string | null;
  order_items: { id: string; name: string; quantity: number; unit_price: number; customizations: string | null }[];
};

function toOrder(row: OrderRow, riders: Map<string, string>): KitchenOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    isTest: row.is_test,
    customerFirstName: row.recipient_name,
    distanceKm: row.distance_km === null ? null : Number(row.distance_km),
    subtotal: Number(row.subtotal),
    note: row.customer_note,
    scheduledFor: row.scheduled_for,
    createdAt: row.created_at,
    notifiedAt: row.kitchen_notified_at ?? row.created_at,
    acceptedAt: row.accepted_at,
    readyBy: row.ready_by,
    updatedAt: row.updated_at,
    declineReason: row.decline_reason,
    items: (row.order_items ?? []).map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unitPrice: Number(i.unit_price), detail: i.customizations })),
    riderName: riders.get(row.id) ?? row.rider_name,
  };
}

async function riderNames(orderIds: string[]): Promise<Map<string, string>> {
  if (!orderIds.length) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("delivery_requests").select("order_id, assigned_rider_name").in("order_id", orderIds);
  if (error) throw new Error(`Could not load riders: ${error.message}`);
  return new Map((data ?? []).filter((d) => d.assigned_rider_name).map((d) => [d.order_id, d.assigned_rider_name as string]));
}

/** The chef's orders in the given statuses. "done" is limited to the most recent 40. */
export async function listKitchenOrders(
  userId: string,
  statuses: OrderStatus[],
  { limit = 40, newestFirst = false, kind = "chef" }: { limit?: number; newestFirst?: boolean; kind?: KitchenKind } = {},
): Promise<KitchenOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("provider_user_id", userId)
    .eq("vendor_type", kind)
    .in("status", statuses)
    .order(newestFirst ? "updated_at" : "created_at", { ascending: !newestFirst })
    .limit(limit);
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  const rows = (data ?? []) as unknown as OrderRow[];
  const needRider = rows.filter((r) => r.status === "rider_assigned" || r.status === "ready_for_pickup").map((r) => r.id);
  const riders = await riderNames(needRider);
  return rows.map((r) => toOrder(r, riders));
}

export async function countKitchenTabs(userId: string, kind: KitchenKind = "chef"): Promise<Record<KitchenTab, number>> {
  const supabase = await createClient();
  const live = [...TAB_STATUSES.new, ...TAB_STATUSES.preparing, ...TAB_STATUSES.ready];
  const { data, error } = await supabase
    .from("orders")
    .select("status")
    .eq("provider_user_id", userId)
    .eq("vendor_type", kind)
    .in("status", live)
    .limit(500);
  if (error) throw new Error(`Could not count orders: ${error.message}`);
  const counts: Record<KitchenTab, number> = { new: 0, preparing: 0, ready: 0, done: 0 };
  for (const r of data ?? []) {
    for (const tab of ["new", "preparing", "ready"] as const) if (TAB_STATUSES[tab].includes(r.status)) counts[tab] += 1;
  }
  return counts;
}

export type TodayStats = { earnedToday: number; ordersToday: number; responseMins: number; unread: number };

export async function getTodayStats(userId: string, now: Date, kind: KitchenKind = "chef"): Promise<TodayStats> {
  const supabase = await createClient();
  const since = startOfLagosDay(now).toISOString();
  const [orders, ledger, config, unread] = await Promise.all([
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("provider_user_id", userId)
      .eq("vendor_type", kind)
      .neq("status", "pending_payment")
      .gte("created_at", since),
    supabase.from("ledger_entries").select("eligible_amount, status").eq("subject_user_id", userId).eq("subject_type", kind).gte("created_at", since),
    supabase.from("dispatch_config").select("chef_response_mins").maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("read", false),
  ]);
  for (const r of [orders, ledger, unread]) if (r.error) throw new Error(`Could not load today: ${r.error.message}`);
  return {
    // Includes test orders: before launch every order is a test order, and this shows the day's work.
    earnedToday: (ledger.data ?? []).filter((e) => e.status !== "reversed").reduce((s, e) => s + Number(e.eligible_amount), 0),
    ordersToday: orders.count ?? 0,
    responseMins: config.data?.chef_response_mins ?? 5,
    unread: unread.count ?? 0,
  };
}

// Menu -------------------------------------------------------------------------------------------

export type Dish = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  calories: number | null;
  prep_minutes: number | null;
  stock_quantity: number | null;
  is_available: boolean;
  image_url: string | null;
};

const DISH_COLUMNS = "id, name, description, price, category, calories, prep_minutes, stock_quantity, is_available, image_url";

function toDish(d: Record<string, unknown>): Dish {
  return {
    id: d.id as string,
    name: d.name as string,
    description: (d.description as string | null) ?? null,
    price: Number(d.price),
    category: (d.category as string | null) ?? null,
    calories: d.calories === null ? null : Number(d.calories),
    prep_minutes: (d.prep_minutes as number | null) ?? null,
    stock_quantity: (d.stock_quantity as number | null) ?? null,
    is_available: Boolean(d.is_available),
    image_url: (d.image_url as string | null) ?? null,
  };
}

export async function listDishes(kitchenId: string): Promise<Dish[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").select(DISH_COLUMNS).eq("chef_profile_id", kitchenId).order("created_at").limit(200);
  if (error) throw new Error(`Could not load your menu: ${error.message}`);
  return (data ?? []).map(toDish);
}

export async function getDish(kitchenId: string, dishId: string): Promise<Dish | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("menu_items").select(DISH_COLUMNS).eq("chef_profile_id", kitchenId).eq("id", dishId).maybeSingle();
  if (error) throw new Error(`Could not load the dish: ${error.message}`);
  return data ? toDish(data) : null;
}

// Earnings -----------------------------------------------------------------------------------------

/** Partners with documents and payouts: the kitchens, plus dietitians. */
export type PartnerKind = KitchenKind | "dietitian";

export type Earnings = {
  entries: LedgerEntry[];
  withdrawals: Withdrawal[];
  pendingSubtotals: number[];
  rate: number;
  payoutAccount: { bankName: string | null; accountNumber: string } | null;
};

export async function getEarnings(userId: string, now: Date, kind: KitchenKind = "chef"): Promise<Earnings> {
  const supabase = await createClient();
  const weekStart = startOfLagosWeek(now);
  // Everything this week for the chart, plus the latest 30 for the list and balance.
  const [ledger, recent, withdrawals, pending, rate, payout] = await Promise.all([
    supabase
      .from("ledger_entries")
      .select("id, note, eligible_amount, paid_amount, fee_rate, status, is_test, created_at")
      .eq("subject_user_id", userId)
      .eq("subject_type", kind)
      .gte("created_at", weekStart.toISOString())
      .limit(1000),
    supabase
      .from("ledger_entries")
      .select("id, note, eligible_amount, paid_amount, fee_rate, status, is_test, created_at")
      .eq("subject_user_id", userId)
      .eq("subject_type", kind)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("withdrawals").select("id, amount, status, created_at").eq("subject_user_id", userId).order("created_at", { ascending: false }).limit(30),
    supabase
      .from("orders")
      .select("subtotal")
      .eq("provider_user_id", userId)
      .eq("vendor_type", kind)
      .in("status", ["accepted", "preparing", "ready_for_pickup", "rider_assigned", "picked_up", "arriving"])
      .limit(200),
    supabase.from("commission_rates").select("rate_percent").eq("subject_type", kind).maybeSingle(),
    supabase.from("payout_settings").select("bank_name, account_number").eq("user_id", userId).maybeSingle(),
  ]);
  for (const r of [ledger, recent, withdrawals, pending, rate, payout]) if (r.error) throw new Error(`Could not load earnings: ${r.error.message}`);

  const toEntry = (e: NonNullable<typeof recent.data>[number]): LedgerEntry => ({
    id: e.id,
    orderNumber: e.note?.startsWith("Order ") ? e.note.slice(6) : null,
    net: Number(e.eligible_amount),
    paid: Number(e.paid_amount),
    feeRate: e.fee_rate === null ? null : Number(e.fee_rate),
    status: e.status,
    isTest: e.is_test,
    createdAt: e.created_at,
  });
  const byId = new Map<string, LedgerEntry>();
  for (const e of [...(recent.data ?? []), ...(ledger.data ?? [])]) byId.set(e.id, toEntry(e));

  let account = payout.data?.account_number ? { bankName: payout.data.bank_name, accountNumber: payout.data.account_number } : null;
  if (!account) account = await applicationPayout(userId, kind);

  return {
    entries: [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    withdrawals: (withdrawals.data ?? []).map((w) => ({ id: w.id, amount: Number(w.amount), status: w.status, createdAt: w.created_at })),
    pendingSubtotals: (pending.data ?? []).map((o) => Number(o.subtotal)),
    rate: rate.data ? Number(rate.data.rate_percent) : 0,
    payoutAccount: account,
  };
}

/** Until payout settings are set up at approval (task 13), fall back to the account given when applying. */
export async function applicationPayout(userId: string, kind: PartnerKind = "chef"): Promise<{ bankName: string | null; accountNumber: string } | null> {
  const app = await approvedChefApplication(userId, kind);
  const payout = app?.details && typeof app.details === "object" && !Array.isArray(app.details) ? (app.details as Record<string, unknown>).payout : null;
  if (!payout || typeof payout !== "object") return null;
  const p = payout as Record<string, unknown>;
  return typeof p.account_number === "string" && p.account_number
    ? { bankName: typeof p.bank_name === "string" ? p.bank_name : null, accountNumber: p.account_number }
    : null;
}

async function approvedChefApplication(userId: string, kind: PartnerKind = "chef") {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_applications")
    .select("details, documents, status, updated_at")
    .eq("user_id", userId)
    .eq("role", kind)
    .in("status", ["approved", "activated"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load your application: ${error.message}`);
  return data;
}

// Verification ------------------------------------------------------------------------------------

/**
 * The chef's verification documents. Rows in verification_documents win; for a kind with no rows,
 * the documents from their approved application count as approved (approval checked them).
 */
export async function getDocuments(userId: string, kind: PartnerKind = "chef"): Promise<DocumentRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("verification_documents")
    .select("kind, status, expires_at, review_note, created_at")
    .eq("user_id", userId)
    .eq("role", kind)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load your documents: ${error.message}`);
  const rows: DocumentRecord[] = (data ?? []).map((d) => ({
    kind: d.kind,
    status: d.status as DocumentRecord["status"],
    expiresAt: d.expires_at,
    reviewNote: d.review_note,
    createdAt: d.created_at,
  }));
  const app = await approvedChefApplication(userId, kind);
  if (app) {
    const have = new Set(rows.map((r) => r.kind));
    for (const doc of parseDocuments(app.documents)) {
      if (have.has(doc.kind)) continue;
      rows.push({ kind: doc.kind, status: "approved", expiresAt: doc.expires_at, reviewNote: null, createdAt: doc.uploaded_at });
    }
  }
  return rows;
}

export async function getPayoutLabel(userId: string, kind: PartnerKind = "chef"): Promise<{ bankName: string | null; accountNumber: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("payout_settings").select("bank_name, account_number").eq("user_id", userId).maybeSingle();
  if (data?.account_number) return { bankName: data.bank_name, accountNumber: data.account_number };
  return applicationPayout(userId, kind);
}

export async function getMaxDeliveryKm(): Promise<number | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("dispatch_config").select("max_delivery_distance_km").maybeSingle();
  return data ? Number(data.max_delivery_distance_km) : null;
}
