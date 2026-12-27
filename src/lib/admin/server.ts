import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parseDetails, parseDocuments, type StoredDocument } from "@/lib/applications/core";
import { distanceKm, VEHICLE_LABEL, type OrderStatus, type VehicleType } from "@/lib/tracking/core";
import type { ApplicableRole } from "@/lib/roles";
import {
  LIVE_STATUSES,
  isAttentionIssue,
  parseNavCounts,
  parseOverview,
  sortRiders,
  type AttentionRow,
  type OrderTab,
  type OverviewStats,
  type QueueFilter,
  type RiderOption,
} from "./core";

// Everything here reads as the signed-in admin, so row-level security and the admin_* functions
// decide what each sub-role sees: orders for operations/finance/support, riders' positions for
// operations, applications and private documents for verification. Health data is never read here.

// Shell and overview ---------------------------------------------------------------------------------

export async function getNavCounts(): Promise<{ orders: number; verification: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_nav_counts");
  if (error) return { orders: 0, verification: 0 };
  return parseNavCounts(data);
}

export async function getOverviewStats(from: Date, to: Date): Promise<OverviewStats> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_overview", { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) throw new Error(`Could not load the overview: ${error.message}`);
  return parseOverview(data);
}

export async function listAttention(limit = 50): Promise<AttentionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_attention_orders", { p_limit: limit });
  if (error) throw new Error(`Could not load orders needing attention: ${error.message}`);
  return (data ?? [])
    .filter((r) => isAttentionIssue(r.issue))
    .map((r) => ({
      orderId: r.order_id,
      orderNumber: r.order_number,
      issue: r.issue as AttentionRow["issue"],
      since: r.since,
      kitchen: r.kitchen,
      problemId: r.problem_id,
      detail: r.detail,
    }));
}

export type ActivityItem = { id: number; actor: string; action: string; details: Record<string, unknown>; at: string };

/** The latest admin actions. Support admins can't read the audit log, so they get none. */
export async function listRecentActivity(limit = 5): Promise<ActivityItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, actor_id, actor_email, action, details, created_at")
    .neq("action", "document.viewed")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  const ids = [...new Set(data.map((r) => r.actor_id).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
    for (const p of people ?? []) if (p.full_name) names.set(p.id, p.full_name.split(" ")[0]);
  }
  return data.map((r) => ({
    id: r.id,
    actor: (r.actor_id && names.get(r.actor_id)) || (r.actor_id ? (r.actor_email ?? "An admin") : "System"),
    action: r.action,
    details: r.details && typeof r.details === "object" && !Array.isArray(r.details) ? (r.details as Record<string, unknown>) : {},
    at: r.created_at,
  }));
}

// Orders ------------------------------------------------------------------------------------------------

export type AdminOrderRow = {
  id: string;
  orderNumber: string;
  kitchen: string;
  isFruitAndBlend: boolean;
  area: string | null;
  status: OrderStatus;
  rider: string | null;
  total: number;
  isTest: boolean;
  createdAt: string;
  scheduledFor: string | null;
  kitchenNotifiedAt: string | null;
  refundStatus: string;
  findingRiderSince: string | null;
};

const ORDER_COLUMNS =
  "id, order_number, provider_name, vendor_type, delivery_area, status, rider_name, total, is_test, created_at, scheduled_for, kitchen_notified_at, refund_status";

type OrderRowDb = {
  id: string;
  order_number: string;
  provider_name: string | null;
  vendor_type: string;
  delivery_area: string | null;
  status: OrderStatus;
  rider_name: string | null;
  total: number;
  is_test: boolean;
  created_at: string;
  scheduled_for: string | null;
  kitchen_notified_at: string | null;
  refund_status: string;
};

async function withDispatch(rows: OrderRowDb[]): Promise<AdminOrderRow[]> {
  const supabase = await createClient();
  const ids = rows.map((r) => r.id);
  const waiting = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabase.from("delivery_requests").select("order_id, created_at").in("order_id", ids).eq("status", "finding_rider");
    for (const d of data ?? []) waiting.set(d.order_id, d.created_at);
  }
  return rows.map((r) => ({
    id: r.id,
    orderNumber: r.order_number,
    kitchen: r.provider_name ?? "Kitchen",
    isFruitAndBlend: r.vendor_type === "fruit_and_blend",
    area: r.delivery_area,
    status: r.status,
    rider: r.rider_name,
    total: Number(r.total),
    isTest: r.is_test,
    createdAt: r.created_at,
    scheduledFor: r.scheduled_for,
    kitchenNotifiedAt: r.kitchen_notified_at,
    refundStatus: r.refund_status,
    findingRiderSince: waiting.get(r.id) ?? null,
  }));
}

/**
 * Orders for a tab, newest first (live and scheduled: oldest first, the ones waiting longest on top).
 * `search` is a safe ilike pattern from searchPattern().
 */
export async function listAdminOrders(tab: OrderTab, search: string | null, now: Date, attentionIds: string[] = []): Promise<AdminOrderRow[]> {
  const supabase = await createClient();
  let q = supabase.from("orders").select(ORDER_COLUMNS);
  const soon = new Date(now.getTime() + 60 * 60000).toISOString();
  if (tab === "live") q = q.in("status", LIVE_STATUSES).order("created_at", { ascending: true });
  else if (tab === "scheduled") q = q.in("status", LIVE_STATUSES).gt("scheduled_for", soon).order("scheduled_for", { ascending: true });
  else if (tab === "completed") q = q.eq("status", "delivered").order("created_at", { ascending: false });
  else if (tab === "cancelled") q = q.in("status", ["cancelled", "refunded", "disputed"]).order("created_at", { ascending: false });
  else {
    if (!attentionIds.length) return [];
    q = q.in("id", attentionIds).order("created_at", { ascending: true });
  }
  if (search) q = q.or(`order_number.ilike.${search},provider_name.ilike.${search},recipient_name.ilike.${search}`);
  const { data, error } = await q.limit(80);
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  let rows = (data ?? []) as OrderRowDb[];
  // Live leaves out orders booked for more than an hour ahead; they sit under Scheduled.
  if (tab === "live") rows = rows.filter((r) => !r.scheduled_for || new Date(r.scheduled_for).getTime() <= new Date(soon).getTime());
  return withDispatch(rows.slice(0, 60));
}

export async function countLiveOrders(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).in("status", LIVE_STATUSES);
  return count ?? 0;
}

export type DispatchProblem = { id: string; kind: string; note: string | null; handedBack: boolean; at: string; resolvedAt: string | null };

export type DispatchDetail = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  kitchen: string;
  pickupAddress: string | null;
  area: string | null;
  deliveryAddress: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  kitchenPhone: string | null;
  items: { name: string; quantity: number }[];
  total: number;
  paymentStatus: string;
  refundStatus: string;
  isTest: boolean;
  createdAt: string;
  readyAt: string | null;
  scheduledFor: string | null;
  cancelReason: string | null;
  declineReason: string | null;
  delivery: {
    id: string;
    status: string;
    offersSent: number;
    createdAt: string;
    noRiderNotifiedAt: string | null;
    rider: string | null;
    riderPhone: string | null;
  } | null;
  problems: DispatchProblem[];
};

export async function getDispatchDetail(orderId: string): Promise<DispatchDetail | null> {
  const supabase = await createClient();
  const { data: o, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, provider_name, provider_user_id, pickup_address, delivery_area, recipient_name, total, payment_status, refund_status, is_test, created_at, ready_at, scheduled_for, cancel_reason, decline_reason",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  if (!o) return null;
  const [items, dr, problems, kitchen, where] = await Promise.all([
    supabase.from("order_items").select("name, quantity").eq("order_id", o.id).limit(30),
    supabase
      .from("delivery_requests")
      .select("id, status, offers_sent, created_at, no_rider_notified_at, assigned_rider_name, rider_phone, pickup_address")
      .eq("order_id", o.id)
      .maybeSingle(),
    supabase
      .from("delivery_problems")
      .select("id, kind, note, handed_back, created_at, resolved_at")
      .eq("order_id", o.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("profiles").select("phone").eq("id", o.provider_user_id).maybeSingle(),
    // Customer phone and address: operations and support only (migration 20261218000002).
    supabase.rpc("order_delivery_details", { p_order_id: o.id }),
  ]);
  const d = dr.data;
  const contact = where.data?.[0];
  return {
    id: o.id,
    orderNumber: o.order_number,
    status: o.status as OrderStatus,
    kitchen: o.provider_name ?? "Kitchen",
    pickupAddress: o.pickup_address ?? d?.pickup_address ?? null,
    area: o.delivery_area,
    deliveryAddress: contact?.delivery_address ?? null,
    recipientName: o.recipient_name,
    recipientPhone: contact?.recipient_phone ?? null,
    kitchenPhone: kitchen.data?.phone ?? null,
    items: (items.data ?? []).map((i) => ({ name: i.name, quantity: i.quantity })),
    total: Number(o.total),
    paymentStatus: o.payment_status,
    refundStatus: o.refund_status,
    isTest: o.is_test,
    createdAt: o.created_at,
    readyAt: o.ready_at,
    scheduledFor: o.scheduled_for,
    cancelReason: o.cancel_reason,
    declineReason: o.decline_reason,
    delivery: d
      ? {
          id: d.id,
          status: d.status,
          offersSent: d.offers_sent,
          createdAt: d.created_at,
          noRiderNotifiedAt: d.no_rider_notified_at,
          rider: d.assigned_rider_name,
          riderPhone: d.rider_phone,
        }
      : null,
    problems: (problems.data ?? []).map((p) => ({
      id: p.id,
      kind: p.kind,
      note: p.note,
      handedBack: p.handed_back,
      at: p.created_at,
      resolvedAt: p.resolved_at,
    })),
  };
}

/**
 * Riders online now (seen in the last 2 minutes), nearest to the pickup first. Operations only:
 * row-level security returns nothing to other admins.
 */
export async function listRidersNear(requestId: string): Promise<RiderOption[]> {
  const supabase = await createClient();
  const cutoff = new Date(Date.now() - 2 * 60000).toISOString();
  const [{ data: dr }, { data: riders }] = await Promise.all([
    supabase.from("delivery_requests").select("pickup_lat, pickup_lng").eq("id", requestId).maybeSingle(),
    supabase
      .from("rider_status")
      .select("user_id, availability, vehicle_type, lat, lng, location_updated_at, last_seen_at, active_delivery_id")
      .in("availability", ["available", "busy"])
      .gt("last_seen_at", cutoff)
      .limit(50),
  ]);
  const list = riders ?? [];
  if (!list.length) return [];
  const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", list.map((r) => r.user_id));
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name ?? "Rider"]));
  const pickup = dr && typeof dr.pickup_lat === "number" && typeof dr.pickup_lng === "number" ? { lat: dr.pickup_lat, lng: dr.pickup_lng } : null;
  const fresh = Date.now() - 30 * 60000;
  return sortRiders(
    list.map((r) => {
      const known =
        pickup && typeof r.lat === "number" && typeof r.lng === "number" && r.location_updated_at && new Date(r.location_updated_at).getTime() > fresh;
      return {
        id: r.user_id,
        name: names.get(r.user_id) ?? "Rider",
        vehicle: VEHICLE_LABEL[r.vehicle_type as VehicleType] ?? "Motorbike",
        km: known ? distanceKm(pickup, { lat: r.lat as number, lng: r.lng as number }) : null,
        onTrip: r.availability === "busy" || !!r.active_delivery_id,
        seenAt: r.last_seen_at,
      };
    }),
  ).slice(0, 8);
}

// Verification --------------------------------------------------------------------------------------------

export type QueueItem = {
  id: string;
  kind: "application" | "renewal";
  role: ApplicableRole;
  name: string;
  area: string | null;
  since: string;
  own: boolean;
  /** Renewals: the document's label. */
  label?: string;
};

const REVIEWABLE = ["submitted", "under_review", "professional_verification_pending", "health_verification_pending"] as const;

export async function listQueue(filter: QueueFilter, userId: string): Promise<{ items: QueueItem[]; counts: Record<QueueFilter, number> }> {
  const supabase = await createClient();
  const [apps, docs] = await Promise.all([
    supabase
      .from("role_applications")
      .select("id, user_id, role, full_name, operating_location, details, submitted_at, created_at")
      .in("status", [...REVIEWABLE])
      .order("submitted_at", { ascending: true, nullsFirst: false })
      .limit(200),
    supabase
      .from("verification_documents")
      .select("id, user_id, role, label, created_at")
      .eq("status", "submitted")
      .order("created_at", { ascending: true })
      .limit(100),
  ]);
  if (apps.error) throw new Error(`Could not load applications: ${apps.error.message}`);
  const ownerIds = [...new Set((docs.data ?? []).map((d) => d.user_id))];
  const owners = new Map<string, string>();
  if (ownerIds.length) {
    const { data } = await supabase.from("profiles").select("id, full_name").in("id", ownerIds);
    for (const p of data ?? []) owners.set(p.id, p.full_name ?? "Partner");
  }
  const appItems: QueueItem[] = (apps.data ?? []).map((a) => {
    const details = parseDetails(a.details);
    return {
      id: a.id,
      kind: "application",
      role: a.role as ApplicableRole,
      name: a.full_name,
      area: (details.operating_location ?? a.operating_location ?? "").split(",")[0].trim() || null,
      since: a.submitted_at ?? a.created_at,
      own: a.user_id === userId,
    };
  });
  const renewalItems: QueueItem[] = (docs.data ?? []).map((d) => ({
    id: d.id,
    kind: "renewal",
    role: d.role as ApplicableRole,
    name: owners.get(d.user_id) ?? "Partner",
    area: null,
    since: d.created_at,
    own: d.user_id === userId,
    label: d.label,
  }));
  const counts: Record<QueueFilter, number> = {
    all: appItems.length,
    chef: appItems.filter((a) => a.role === "chef").length,
    dietitian: appItems.filter((a) => a.role === "dietitian").length,
    fruit_and_blend: appItems.filter((a) => a.role === "fruit_and_blend").length,
    rider: appItems.filter((a) => a.role === "rider").length,
    renewals: renewalItems.length,
  };
  const items = filter === "renewals" ? renewalItems : filter === "all" ? appItems : appItems.filter((a) => a.role === filter);
  return { items, counts };
}

export type ReviewApplication = {
  id: string;
  reference: string;
  role: ApplicableRole;
  status: string;
  own: boolean;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  submittedAt: string | null;
  /** Role answers, without bank details. */
  details: Record<string, string>;
  documents: StoredDocument[];
  reviewNote: string | null;
  history: { at: string; decision: string; note: string | null }[];
};

export async function getReviewApplication(id: string, userId: string): Promise<ReviewApplication | null> {
  const supabase = await createClient();
  const { data: a, error } = await supabase
    .from("role_applications")
    .select("id, reference, user_id, role, status, full_name, phone, email, date_of_birth, submitted_at, details, documents, review_note, history")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the application: ${error.message}`);
  if (!a) return null;
  const details = parseDetails(a.details);
  delete details.payout;
  const history = Array.isArray(a.history)
    ? (a.history as unknown[])
        .filter((h): h is Record<string, unknown> => !!h && typeof h === "object" && !Array.isArray(h))
        .map((h) => ({ at: String(h.at ?? ""), decision: String(h.decision ?? ""), note: typeof h.note === "string" ? h.note : null }))
    : [];
  return {
    id: a.id,
    reference: a.reference,
    role: a.role as ApplicableRole,
    status: a.status,
    own: a.user_id === userId,
    fullName: a.full_name,
    phone: a.phone,
    email: a.email,
    dateOfBirth: a.date_of_birth,
    submittedAt: a.submitted_at,
    details,
    documents: parseDocuments(a.documents),
    reviewNote: a.review_note,
    history,
  };
}

export type ReviewRenewal = {
  id: string;
  role: ApplicableRole;
  owner: string;
  own: boolean;
  kind: string;
  label: string;
  fileName: string | null;
  expiresAt: string | null;
  createdAt: string;
  status: string;
  /** The approved copy this one replaces, if any. */
  previousExpiresAt: string | null;
};

export async function getReviewRenewal(id: string, userId: string): Promise<ReviewRenewal | null> {
  const supabase = await createClient();
  const { data: d, error } = await supabase
    .from("verification_documents")
    .select("id, user_id, role, kind, label, file_name, expires_at, created_at, status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the document: ${error.message}`);
  if (!d) return null;
  const [{ data: owner }, { data: prev }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", d.user_id).maybeSingle(),
    supabase
      .from("verification_documents")
      .select("expires_at")
      .eq("user_id", d.user_id)
      .eq("role", d.role)
      .eq("kind", d.kind)
      .eq("status", "approved")
      .lt("created_at", d.created_at)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    id: d.id,
    role: d.role as ApplicableRole,
    owner: owner?.full_name ?? "Partner",
    own: d.user_id === userId,
    kind: d.kind,
    label: d.label,
    fileName: d.file_name,
    expiresAt: d.expires_at,
    createdAt: d.created_at,
    status: d.status,
    previousExpiresAt: prev?.expires_at ?? null,
  };
}
