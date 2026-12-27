import "server-only";
import { createClient } from "@/lib/supabase/server";
import { AUDIT_PAGE_SIZE, CUSTOMER_PAGE_SIZE, type AuditEntry, type AuditFilters, type CustomerDetail, type CustomerRow, type CustomerStats } from "./core";

// Audit log and Customers read through database functions that check the admin role and return
// only what these screens show. Customer reads never include health profiles, goals or notes.

export async function getAuditEntries(f: AuditFilters, limit = AUDIT_PAGE_SIZE): Promise<{ entries: AuditEntry[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_audit_entries", {
    p_search: f.q || undefined,
    p_who: f.who,
    p_action: f.action || undefined,
    // null = all time; the generated type doesn't allow null for an int with a default.
    p_days: (f.days ?? null) as number,
    p_limit: limit,
    p_offset: limit === AUDIT_PAGE_SIZE ? (f.page - 1) * AUDIT_PAGE_SIZE : 0,
  });
  if (error) throw new Error(`Could not load the audit log: ${error.message}`);
  const rows = data ?? [];
  return {
    total: rows.length ? Number(rows[0].total_count) : 0,
    entries: rows.map((r) => ({
      id: Number(r.id),
      at: r.created_at,
      actorName: r.actor_name,
      actorEmail: r.actor_email,
      isSystem: r.actor_id === null && !r.actor_email,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      details: r.details && typeof r.details === "object" && !Array.isArray(r.details) ? (r.details as Record<string, unknown>) : {},
    })),
  };
}

export async function getCustomers(q: string, page: number): Promise<{ customers: CustomerRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_customers", {
    p_search: q || undefined,
    p_limit: CUSTOMER_PAGE_SIZE,
    p_offset: (page - 1) * CUSTOMER_PAGE_SIZE,
  });
  if (error) throw new Error(`Could not load customers: ${error.message}`);
  const rows = data ?? [];
  return {
    total: rows.length ? Number(rows[0].total_count) : 0,
    customers: rows.map((r) => ({
      id: r.id,
      name: r.full_name?.trim() || r.email || "No name yet",
      phone: r.phone,
      email: r.email,
      area: r.area,
      orders: Number(r.orders_count),
      lastOrderAt: r.last_order_at,
      openComplaints: Number(r.open_complaints),
      suspended: r.suspended,
    })),
  };
}

export async function getCustomerStats(): Promise<CustomerStats> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_customer_stats");
  if (error) throw new Error(`Could not load customer totals: ${error.message}`);
  const s = (data ?? {}) as Record<string, unknown>;
  return {
    total: Number(s.total ?? 0),
    newThisWeek: Number(s.new_this_week ?? 0),
    repeatPercent: s.repeat_percent === null || s.repeat_percent === undefined ? null : Number(s.repeat_percent),
    openComplaints: Number(s.open_complaints ?? 0),
  };
}

type Obj = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v : null);

export async function getCustomerDetail(id: string): Promise<CustomerDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_customer_detail", { p_id: id });
  if (error) {
    if (error.message === "customer_missing") return null;
    throw new Error(`Could not load the customer: ${error.message}`);
  }
  const d = (data ?? {}) as Obj;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Obj[]) : []);
  return {
    id: String(d.id),
    name: text(d.full_name)?.trim() || text(d.email) || "No name yet",
    phone: text(d.phone),
    email: text(d.email),
    area: text(d.area),
    joinedAt: String(d.joined_at),
    suspendedAt: text(d.suspended_at),
    suspendedReason: text(d.suspended_reason),
    isAdmin: d.is_admin === true,
    complaints: list(d.complaints).map((c) => ({
      orderId: String(c.order_id),
      orderNumber: String(c.order_number),
      provider: text(c.provider),
      state: String(c.state),
      note: text(c.note),
      at: String(c.at),
    })),
    recentOrders: list(d.recent_orders).map((o) => ({
      orderId: String(o.order_id),
      orderNumber: String(o.order_number),
      provider: text(o.provider),
      total: Number(o.total),
      status: String(o.status),
      refundStatus: String(o.refund_status),
      isTest: o.is_test === true,
      createdAt: String(o.created_at),
    })),
  };
}
