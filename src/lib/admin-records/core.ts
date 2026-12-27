// Pure helpers for the admin Audit log and Customers screens (no database, unit tested).

import type { Tone } from "@/components/ui/badge";
import { formatNaira } from "@/lib/format";

// Audit log -----------------------------------------------------------------------------------------

/** Friendly label and badge colour for each action name ("area.verb"). Unknown actions fall back. */
export const AUDIT_ACTIONS: Record<string, { label: string; tone: Tone }> = {
  // Verification (admin overview thread)
  "application.approved": { label: "Approved", tone: "success" },
  "application.rejected": { label: "Rejected", tone: "danger" },
  "application.changes_requested": { label: "Asked for changes", tone: "attention" },
  "document.viewed": { label: "Viewed document", tone: "info" },
  "document.approved": { label: "Approved document", tone: "success" },
  "document.rejected": { label: "Rejected document", tone: "danger" },
  // Orders & dispatch
  "order.cancelled": { label: "Cancelled order", tone: "danger" },
  "delivery.rider_assigned": { label: "Assigned rider", tone: "neutral" },
  "delivery.problem_resolved": { label: "Resolved problem", tone: "success" },
  // Money
  "earnings.released": { label: "Released earnings", tone: "success" },
  "withdrawal.requested": { label: "Asked for payout", tone: "neutral" },
  "withdrawal.approved": { label: "Approved payout", tone: "success" },
  "withdrawal.held": { label: "Held payout", tone: "attention" },
  "withdrawal.released": { label: "Released hold", tone: "neutral" },
  "withdrawal.retried": { label: "Retried payout", tone: "neutral" },
  "withdrawal.paid": { label: "Paid out", tone: "success" },
  "withdrawal.failed": { label: "Transfer failed", tone: "danger" },
  // Customers and accounts
  "customer.suspended": { label: "Suspended", tone: "danger" },
  "customer.restored": { label: "Restored", tone: "success" },
  "account.deleted": { label: "Deleted account", tone: "danger" },
  // Settings and team
  "settings.changed": { label: "Changed setting", tone: "warning" },
  "admin.added": { label: "Added admin", tone: "warning" },
  "admin.role_changed": { label: "Changed admin role", tone: "warning" },
  "admin.removed": { label: "Removed admin", tone: "warning" },
  "audit.exported": { label: "Exported log", tone: "neutral" },
};

export function auditAction(action: string): { label: string; tone: Tone } {
  const known = AUDIT_ACTIONS[action];
  if (known) return known;
  const verb = action.split(".").pop() ?? action;
  return { label: verb.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()), tone: "neutral" };
}

/** Choices for the "All actions" filter: whole areas (prefix ending in ".") first. */
export const AUDIT_ACTION_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "All actions" },
  { value: "application.", label: "Applications" },
  { value: "document.", label: "Documents" },
  { value: "order.", label: "Orders" },
  { value: "delivery.", label: "Dispatch" },
  { value: "earnings.", label: "Earnings" },
  { value: "withdrawal.", label: "Payouts" },
  { value: "customer.", label: "Customers" },
  { value: "settings.", label: "Settings" },
  { value: "admin.", label: "Admin team" },
  { value: "account.", label: "Accounts" },
  { value: "audit.", label: "Exports" },
];

export const AUDIT_WHO = [
  { value: "everyone", label: "Everyone" },
  { value: "admins", label: "Admins" },
  { value: "system", label: "System" },
] as const;

export const AUDIT_DAYS = [
  { value: "1", label: "Last 24 hours" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
] as const;

export const AUDIT_PAGE_SIZE = 25;

export type AuditFilters = { q: string; who: "everyone" | "admins" | "system"; action: string; days: number | null; page: number };

export function parseAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const who = AUDIT_WHO.some((w) => w.value === one("who")) ? (one("who") as AuditFilters["who"]) : "everyone";
  const action = AUDIT_ACTION_FILTERS.some((a) => a.value === one("action")) || one("action") in AUDIT_ACTIONS ? one("action") : "";
  const daysRaw = one("days") || "7";
  const days = daysRaw === "all" ? null : AUDIT_DAYS.some((d) => d.value === daysRaw) ? Number(daysRaw) : 7;
  const page = Math.min(Math.max(Number.parseInt(one("page"), 10) || 1, 1), 1000);
  return { q: one("q").trim().slice(0, 80), who, action, days, page };
}

/** Query string for a filter set, keeping defaults out of the URL. */
export function auditQuery(f: AuditFilters, over: Partial<AuditFilters> = {}): string {
  const v = { ...f, ...over };
  const p = new URLSearchParams();
  if (v.q) p.set("q", v.q);
  if (v.who !== "everyone") p.set("who", v.who);
  if (v.action) p.set("action", v.action);
  if (v.days !== 7) p.set("days", v.days === null ? "all" : String(v.days));
  if (v.page > 1) p.set("page", String(v.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export type AuditEntry = {
  id: number;
  at: string;
  actorName: string | null;
  actorEmail: string | null;
  isSystem: boolean;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
};

/** "David (admin)", "System", or the email when the profile has no name. */
export function auditWho(e: Pick<AuditEntry, "isSystem" | "actorName" | "actorEmail">): string {
  if (e.isSystem) return "System";
  return e.actorName?.trim() || e.actorEmail || "Deleted account";
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const money = (v: unknown) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : formatNaira(Number(v)));

const ROLE_WORDS: Record<string, string> = { chef: "Chef", fruit_and_blend: "Vendor", rider: "Rider", dietitian: "Dietitian" };

/** The "Record" column: what the action was about. */
export function auditRecord(e: Pick<AuditEntry, "action" | "targetType" | "targetId" | "details">): string {
  const d = e.details;
  const payee = str(d.payee);
  const role = str(d.role);
  if (e.action === "earnings.released") return [str(d.note), payee].filter(Boolean).join(" · ") || "Earnings";
  if (e.action.startsWith("withdrawal.")) return [payee, role ? ROLE_WORDS[role] ?? role : null].filter(Boolean).join(" · ") || "Withdrawal";
  if (e.action === "settings.changed") {
    const t = e.targetId;
    if (t === "fees_and_settings") return "Fees & settings";
    if (t === "dispatch_config") return "Dispatch settings";
    if (t === "commission_rates") return "Commission rates";
    if (t === "fee_configuration") return "Service fees";
    if (t === "verification_config") return "Verification settings";
    if (t === "system_control") return "System switches";
    return "Settings";
  }
  if (e.action.startsWith("admin.")) return str(d.email) ?? "Admin team";
  if (e.action === "audit.exported") return "Audit log";
  const named = str(d.order_number) ?? str(d.name) ?? str(d.applicant) ?? str(d.customer);
  if (named) return [named, str(d.label) ?? str(d.document)].filter(Boolean).join(" · ");
  if (e.targetType && e.targetId) return `${e.targetType.replace(/_/g, " ")} ${e.targetId.slice(0, 8)}`;
  return e.targetType?.replace(/_/g, " ") ?? "—";
}

function showValue(key: string, v: unknown): string {
  if (v === null || v === undefined) return "none";
  if (typeof v === "boolean") return v ? "on" : "off";
  if (Array.isArray(v)) return v.length ? v.join(", ") : "none";
  if (/fee|amount/.test(key) && !/rate|secs|offers|days/.test(key) && !Number.isNaN(Number(v))) return formatNaira(Number(v));
  if (/rate|share|percent/.test(key)) return `${Number(v)}%`;
  if (/secs/.test(key)) return `${Number(v)} s`;
  if (/days/.test(key)) return `${Number(v)} days`;
  return String(v);
}

const SETTING_WORDS: Record<string, string> = {
  chef_rate: "Chef commission",
  fruit_and_blend_rate: "Fruit & Blend commission",
  dietitian_rate: "Dietitian commission",
  rider_platform_rate: "NutriChef's share of delivery",
  unconfirmed: "Unconfirmed rates",
  service_fee: "Service fee",
  delivery_base_fee: "Base delivery fee",
  rider_offer_secs: "Rider offer time",
  alert_after_offers: "Alert after offers",
  reminder_days: "Expiry reminder",
  hide_on_expiry: "Hide on expiry",
};

/** The "Details" column, in a sentence or two. */
export function auditDetails(e: Pick<AuditEntry, "action" | "details">): string {
  const d = e.details;
  switch (e.action) {
    case "earnings.released": {
      const parts = [money(d.net) ? `${money(d.net)} after fee` : null, d.test === true ? "test order" : null];
      return parts.filter(Boolean).join(" · ") || "Earnings released";
    }
    case "withdrawal.requested":
    case "withdrawal.approved":
    case "withdrawal.released":
    case "withdrawal.retried":
      return [money(d.amount), str(d.note)].filter(Boolean).join(" · ");
    case "withdrawal.held":
      return [money(d.amount), str(d.note) ? `“${str(d.note)}”` : null].filter(Boolean).join(" · ");
    case "withdrawal.paid":
      return [money(d.amount), str(d.reference) ? `ref ${str(d.reference)}` : null].filter(Boolean).join(" · ");
    case "withdrawal.failed":
      return [money(d.amount), str(d.reason)].filter(Boolean).join(" · ");
    case "customer.suspended":
      return str(d.reason) ? `Reason: ${str(d.reason)}` : "";
    case "settings.changed": {
      const changes = d.changes && typeof d.changes === "object" ? (d.changes as Record<string, unknown>) : {};
      return Object.entries(changes)
        .map(([k, pair]) => {
          const [from, to] = Array.isArray(pair) ? pair : [undefined, undefined];
          const key = k.includes(".") ? k.split(".").pop()! : k;
          return `${SETTING_WORDS[k] ?? SETTING_WORDS[key] ?? key.replace(/_/g, " ")} ${showValue(key, from)} → ${showValue(key, to)}`;
        })
        .join(" · ");
    }
    case "admin.added":
      return `As ${String(d.to ?? "admin").replace(/_/g, " ")}`;
    case "admin.role_changed":
      return `${String(d.from ?? "").replace(/_/g, " ")} → ${String(d.to ?? "").replace(/_/g, " ")}`;
    case "admin.removed":
      return `Was ${String(d.role ?? "admin").replace(/_/g, " ")}`;
    case "audit.exported":
      return typeof d.rows === "number" ? `${d.rows} rows` : "";
    case "account.deleted":
      return d.kept_records === true ? "Records kept, details removed" : "Removed completely";
    default: {
      const text = str(d.reason) ?? str(d.note) ?? str(d.summary);
      return text ?? "";
    }
  }
}

/** One CSV field, quoted when needed. Cells that start like a formula are made inert. */
export function csvCell(value: string): string {
  let v = value ?? "";
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function auditCsv(entries: AuditEntry[]): string {
  const header = ["Time (UTC)", "Who", "Email", "Action", "Record", "Details", "Target type", "Target id"];
  const rows = entries.map((e) => [
    e.at,
    auditWho(e),
    e.actorEmail ?? "",
    auditAction(e.action).label,
    auditRecord(e),
    auditDetails(e),
    e.targetType ?? "",
    e.targetId ?? "",
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// Customers -----------------------------------------------------------------------------------------

export const CUSTOMER_PAGE_SIZE = 25;

export type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  area: string | null;
  orders: number;
  lastOrderAt: string | null;
  openComplaints: number;
  suspended: boolean;
};

export type CustomerStats = { total: number; newThisWeek: number; repeatPercent: number | null; openComplaints: number };

export type CustomerDetail = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  area: string | null;
  joinedAt: string;
  suspendedAt: string | null;
  suspendedReason: string | null;
  isAdmin: boolean;
  complaints: { orderId: string; orderNumber: string; provider: string | null; state: string; note: string | null; at: string }[];
  recentOrders: { orderId: string; orderNumber: string; provider: string | null; total: number; status: string; refundStatus: string; isTest: boolean; createdAt: string }[];
};

/** +2348031234567 → "+234 803 ••• 4567". Unknown formats keep only the last 4. */
export function maskPhone(phone: string | null): string {
  if (!phone) return "—";
  const m = /^\+234(\d{3})\d{3}(\d{4})$/.exec(phone);
  if (m) return `+234 ${m[1]} ••• ${m[2]}`;
  return phone.length > 4 ? `••• ${phone.slice(-4)}` : phone;
}

/** +2348031234567 → "+234 803 123 4567". */
export function formatPhone(phone: string | null): string {
  if (!phone) return "—";
  const m = /^\+234(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return m ? `+234 ${m[1]} ${m[2]} ${m[3]}` : phone;
}

export function customerStatus(c: Pick<CustomerRow, "suspended" | "openComplaints">): { label: string; tone: Tone } {
  if (c.suspended) return { label: "Suspended", tone: "danger" };
  if (c.openComplaints > 0) return { label: "Open complaint", tone: "attention" };
  return { label: "Active", tone: "success" };
}

const SUSPEND_ERRORS: Record<string, string> = {
  not_allowed: "Only operations admins can suspend or restore customers.",
  customer_missing: "We couldn't find that customer.",
  own_account: "You can't suspend your own account.",
  admin_account: "This person is an admin. Remove their admin role first.",
  reason_needed: "Add the reason. The customer's next order attempt is refused, and the team sees why here.",
};

export function suspendErrorMessage(code: string | null | undefined): string {
  return (code && SUSPEND_ERRORS[code]) || "That didn't work. Please try again.";
}

export function isKnownSuspendError(code: string | null | undefined): boolean {
  return Boolean(code && code in SUSPEND_ERRORS);
}

export function parseCustomerParams(params: Record<string, string | string[] | undefined>): { q: string; page: number; id: string | null } {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const id = /^[0-9a-f-]{36}$/i.test(one("id")) ? one("id") : null;
  return { q: one("q").trim().slice(0, 80), page: Math.min(Math.max(Number.parseInt(one("page"), 10) || 1, 1), 1000), id };
}

export function customerQuery(p: { q: string; page: number; id: string | null }, over: Partial<{ q: string; page: number; id: string | null }> = {}): string {
  const v = { ...p, ...over };
  const s = new URLSearchParams();
  if (v.q) s.set("q", v.q);
  if (v.page > 1) s.set("page", String(v.page));
  if (v.id) s.set("id", v.id);
  const out = s.toString();
  return out ? `?${out}` : "";
}

// Times -----------------------------------------------------------------------------------------------

const DAY = 24 * 60 * 60 * 1000;
const lagosDay = (d: Date) => Math.floor((d.getTime() + 60 * 60 * 1000) / DAY); // Lagos is UTC+1 all year

/** "Today, 3:22 PM", "Yesterday, 6:40 PM", "12 Dec, 9:12 AM" in Lagos time. */
export function adminWhen(when: Date, now: Date): string {
  const time = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" })
    .format(when)
    .toUpperCase();
  const diff = lagosDay(now) - lagosDay(when);
  if (diff === 0) return `Today, ${time}`;
  if (diff === 1) return `Yesterday, ${time}`;
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos", ...(diff > 300 ? { year: "numeric" } : {}) }).format(when);
  return `${day}, ${time}`;
}

/** "Today", "Yesterday", "3 days ago", "2 weeks ago", "4 months ago". */
export function daysAgo(when: Date, now: Date): string {
  const diff = Math.max(0, lagosDay(now) - lagosDay(when));
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  if (diff < 30) return `${Math.floor(diff / 7)} week${diff < 14 ? "" : "s"} ago`;
  if (diff < 365) return `${Math.floor(diff / 30)} month${diff < 60 ? "" : "s"} ago`;
  return `${Math.floor(diff / 365)} year${diff < 730 ? "" : "s"} ago`;
}

/** "December 2026" */
export function monthYear(when: Date): string {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(when);
}
