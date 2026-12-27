// Admin operations (Overview, Orders & dispatch, Verification): pure helpers shared by pages, actions
// and tests. Database errors are short codes raised by the admin_* functions; ADMIN_MESSAGES words them.
import type { Tone } from "@/components/ui/badge";
import { startOfLagosDay } from "@/lib/chef/core";
import type { ApplicableRole } from "@/lib/roles";
import { statusBadge, type OrderStatus } from "@/lib/tracking/core";

// Periods ------------------------------------------------------------------------------------------

export type Period = "today" | "7d" | "30d";
export const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

export function periodFromParam(value: unknown): Period {
  return value === "7d" || value === "30d" ? value : "today";
}

/** From the start of the Lagos day (today, or 6 / 29 days before) up to now. */
export function periodRange(period: Period, now: Date): { from: Date; to: Date } {
  const start = startOfLagosDay(now);
  const days = period === "7d" ? 6 : period === "30d" ? 29 : 0;
  return { from: new Date(start.getTime() - days * 24 * 3600 * 1000), to: now };
}

// Overview -------------------------------------------------------------------------------------------

export type OverviewStats = {
  orders: number;
  testOrders: number;
  grossSales: number;
  activeKitchens: number;
  ridersOnline: number;
  queue: Record<ApplicableRole, number>;
  renewals: number;
  oldestApplication: string | null;
  expiringDocuments: number;
  payoutsWaiting: number;
  payoutsWaitingTotal: number;
};

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : 0);

/** The admin_overview result, read defensively (it is JSON). */
export function parseOverview(value: unknown): OverviewStats {
  const o = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const q = o.queue && typeof o.queue === "object" && !Array.isArray(o.queue) ? (o.queue as Record<string, unknown>) : {};
  return {
    orders: num(o.orders),
    testOrders: num(o.test_orders),
    grossSales: num(o.gross_sales),
    activeKitchens: num(o.active_kitchens),
    ridersOnline: num(o.riders_online),
    queue: { chef: num(q.chef), dietitian: num(q.dietitian), fruit_and_blend: num(q.fruit_and_blend), rider: num(q.rider) },
    renewals: num(o.renewals),
    oldestApplication: typeof o.oldest_application === "string" ? o.oldest_application : null,
    expiringDocuments: num(o.expiring_documents),
    payoutsWaiting: num(o.payouts_waiting),
    payoutsWaitingTotal: num(o.payouts_waiting_total),
  };
}

export function parseNavCounts(value: unknown): { orders: number; verification: number } {
  const o = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return { orders: num(o.orders), verification: num(o.verification) };
}

// Waiting times -------------------------------------------------------------------------------------

/** "6 min", "1 h", "1 h 20 min", "2 days". */
export function waitingLabel(since: string | Date, now: Date): string {
  const mins = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const rest = mins % 60;
    return rest >= 5 ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

/** "2 days ago", "3 h ago", "just now". */
export function agoLabel(since: string | Date, now: Date): string {
  const mins = Math.floor((now.getTime() - new Date(since).getTime()) / 60000);
  if (mins < 1) return "just now";
  return `${waitingLabel(since, now)} ago`;
}

const timeFmt = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true });
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short" });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" });

/** "2:14 PM" today, "12 Dec, 2:14 PM" before. */
export function clockLabel(at: string | Date, now: Date): string {
  const d = new Date(at);
  const time = timeFmt.format(d).replace(/\s?([ap])\.?m\.?$/i, (_, p: string) => ` ${p.toUpperCase()}M`);
  return dayKeyFmt.format(d) === dayKeyFmt.format(now) ? time : `${dayFmt.format(d)}, ${time}`;
}

// Attention ------------------------------------------------------------------------------------------

export type AttentionIssue = "no_rider" | "kitchen_late" | "rider_problem";

export type AttentionRow = {
  orderId: string;
  orderNumber: string;
  issue: AttentionIssue;
  since: string;
  kitchen: string | null;
  problemId: string | null;
  detail: string | null;
};

export const ISSUE_LABEL: Record<AttentionIssue, { label: string; tone: Tone; action: string }> = {
  no_rider: { label: "No rider found", tone: "danger", action: "Assign" },
  kitchen_late: { label: "Kitchen hasn't accepted", tone: "attention", action: "Call kitchen" },
  rider_problem: { label: "Rider reported a problem", tone: "attention", action: "Review" },
};

export function isAttentionIssue(v: unknown): v is AttentionIssue {
  return v === "no_rider" || v === "kitchen_late" || v === "rider_problem";
}

// Orders list -------------------------------------------------------------------------------------------

export type OrderTab = "live" | "attention" | "scheduled" | "completed" | "cancelled";
export const ORDER_TABS: { value: OrderTab; label: string }[] = [
  { value: "live", label: "Live" },
  { value: "attention", label: "Needs attention" },
  { value: "scheduled", label: "Scheduled" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled & refunds" },
];

export function orderTabFromParam(value: unknown): OrderTab {
  return ORDER_TABS.some((t) => t.value === value) ? (value as OrderTab) : "live";
}

export const LIVE_STATUSES: OrderStatus[] = [
  "paid",
  "awaiting_chef",
  "accepted",
  "preparing",
  "ready_for_pickup",
  "rider_assigned",
  "picked_up",
  "arriving",
];

/** Statuses operations may still cancel (food not yet handed over). */
export function canCancel(status: OrderStatus): boolean {
  return (LIVE_STATUSES as string[]).includes(status);
}

/**
 * The admin status pill. Live waits read as the canvas does: "No rider · 22 min",
 * "Awaiting chef · 6 min". Everything else uses the customer's wording.
 */
export function adminStatusBadge(
  o: { status: OrderStatus; refundStatus: string; findingRiderSince: string | null; kitchenNotifiedAt: string | null },
  now: Date,
): { label: string; tone: Tone } {
  if (o.findingRiderSince && (o.status === "ready_for_pickup" || o.status === "preparing" || o.status === "accepted")) {
    return { label: `Finding rider · ${waitingLabel(o.findingRiderSince, now)}`, tone: "danger" };
  }
  if (o.status === "paid" || o.status === "awaiting_chef") {
    return { label: o.kitchenNotifiedAt ? `Awaiting kitchen · ${waitingLabel(o.kitchenNotifiedAt, now)}` : "Awaiting kitchen", tone: "attention" };
  }
  if (o.status === "cancelled" && o.refundStatus === "pending") return { label: "Cancelled · refund due", tone: "danger" };
  return statusBadge(o.status);
}

/** Search box text to a safe ilike pattern, or null for nothing to search. */
export function searchPattern(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value
    .replace(/[^\p{L}\p{N}\s'&-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return clean.length >= 2 ? `%${clean}%` : null;
}

// Dispatch --------------------------------------------------------------------------------------------

export type RiderOption = {
  id: string;
  name: string;
  vehicle: string;
  km: number | null;
  onTrip: boolean;
  seenAt: string | null;
};

/** Free riders first, nearest first; riders without a known distance last. */
export function sortRiders(riders: RiderOption[]): RiderOption[] {
  return [...riders].sort((a, b) => {
    if (a.onTrip !== b.onTrip) return a.onTrip ? 1 : -1;
    if (a.km === null && b.km === null) return a.name.localeCompare(b.name);
    if (a.km === null) return 1;
    if (b.km === null) return -1;
    return a.km - b.km;
  });
}

export const CANCEL_REASONS = [
  "Customer asked to cancel",
  "Kitchen can't make it",
  "No rider available",
  "Payment problem",
] as const;

// Verification ----------------------------------------------------------------------------------------

/** Matches private.review_checklist in the database. Every item must be ticked to approve. */
export const CHECKLISTS: Record<ApplicableRole, { key: string; label: string }[]> = {
  chef: [
    { key: "id_matches", label: "ID is clear and matches the applicant" },
    { key: "certificate_valid", label: "Health certificate is valid and not expired" },
    { key: "kitchen_safe", label: "Kitchen looks clean and safe for food prep" },
  ],
  fruit_and_blend: [
    { key: "id_matches", label: "ID is clear and matches the applicant" },
    { key: "certificate_valid", label: "Health certificate is valid and not expired" },
    { key: "prep_area_safe", label: "Prep area looks clean and safe for fresh fruit" },
  ],
  rider: [
    { key: "id_matches", label: "ID is clear and matches the applicant" },
    { key: "vehicle_matches", label: "Vehicle photo matches the vehicle and plate given" },
    { key: "licence_checked", label: "Licence is valid, or not needed for a bicycle" },
  ],
  dietitian: [
    { key: "id_matches", label: "ID is clear and matches the applicant" },
    { key: "licence_valid", label: "Practising licence is current and the number checks out with the council" },
    { key: "qualification_valid", label: "Degree or qualification certificate is genuine" },
  ],
};

export function cleanChecked(role: ApplicableRole, raw: unknown): string[] {
  const keys = new Set(CHECKLISTS[role].map((c) => c.key));
  return Array.isArray(raw) ? [...new Set(raw.filter((k): k is string => typeof k === "string" && keys.has(k)))] : [];
}

export function checklistComplete(role: ApplicableRole, checked: string[]): boolean {
  return CHECKLISTS[role].every((c) => checked.includes(c.key));
}

export type QueueFilter = "all" | ApplicableRole | "renewals";

export const ROLE_PLURAL: Record<ApplicableRole, string> = {
  chef: "Chefs",
  dietitian: "Dietitians",
  fruit_and_blend: "Vendors",
  rider: "Riders",
};

export const ROLE_SINGULAR: Record<ApplicableRole, string> = {
  chef: "Chef",
  dietitian: "Dietitian",
  fruit_and_blend: "Fruit & Blend",
  rider: "Rider",
};

export const APPROVE_LABEL: Record<ApplicableRole, string> = {
  chef: "Approve chef",
  dietitian: "Approve dietitian",
  fruit_and_blend: "Approve vendor",
  rider: "Approve rider",
};

export function queueFilterFromParam(value: unknown): QueueFilter {
  return value === "chef" || value === "dietitian" || value === "fruit_and_blend" || value === "rider" || value === "renewals" ? value : "all";
}

export type Decision = "approve" | "reject" | "request_changes";
export function isDecision(v: unknown): v is Decision {
  return v === "approve" || v === "reject" || v === "request_changes";
}

/** Is a document a photo the browser can show, by its file name. */
export function isImagePath(path: string): boolean {
  return /\.(jpe?g|png|webp)$/i.test(path);
}

// Activity -------------------------------------------------------------------------------------------------

const ACTION_WORDS: Record<string, string> = {
  "application.approved": "approved",
  "application.rejected": "rejected",
  "application.changes_requested": "asked for changes on",
  "document.viewed": "viewed a document for",
  "document.approved": "approved a document for",
  "document.rejected": "rejected a document for",
  "order.cancelled": "cancelled",
  "delivery.rider_assigned": "gave a rider to",
  "delivery.problem_resolved": "closed a rider problem on",
};

/** "approved Amara's Kitchen" style line for the Overview's recent activity. */
export function activityLine(action: string, details: Record<string, unknown>): string {
  const verb = ACTION_WORDS[action] ?? action.replace(/[._]/g, " ");
  const subject =
    (typeof details.applicant === "string" && details.applicant) ||
    (typeof details.order_number === "string" && `#${details.order_number}`) ||
    (typeof details.reference === "string" && details.reference) ||
    "";
  return subject ? `${verb} ${subject}` : verb;
}

// Errors ------------------------------------------------------------------------------------------------------

const MESSAGES: Record<string, string> = {
  not_signed_in: "Please sign in again.",
  not_allowed: "Your admin role can't do this. Ask a super admin if you need it.",
  delivery_missing: "We couldn't find that delivery.",
  delivery_not_waiting: "This delivery already has a rider or has finished.",
  rider_unavailable: "That rider just went offline or took another trip. Pick someone else.",
  order_missing: "We couldn't find that order.",
  order_closed: "This order is already delivered or closed.",
  reason_needed: "Give a short reason. The customer and kitchen will see it.",
  problem_missing: "We couldn't find that problem report.",
  application_missing: "We couldn't find that application.",
  cannot_review_own_application: "You can't review your own application. Another reviewer must do it.",
  not_reviewable: "This application has already been decided or is back with the applicant.",
  bad_decision: "Choose approve, reject or request changes.",
  note_needed: "Write a note to the applicant first. They'll see it.",
  checklist_incomplete: "Tick every item on the checklist before approving.",
  document_missing: "We couldn't find that document.",
  cannot_review_own_document: "You can't review your own documents.",
  no_secret_key: "Documents can't be opened yet: the server's Supabase secret key isn't set.",
};

export function adminMessage(code: string | null | undefined): string {
  return (code && MESSAGES[code]) || "Something went wrong. Please try again.";
}

export function isKnownAdminError(code: string): boolean {
  return code in MESSAGES;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** A document's expiry ("2027-06-30") as "Expires 30 Jun 2027", flagged when past or within 14 days. */
export function expiryLabel(date: string | null, now: Date): { label: string; state: "ok" | "soon" | "expired" } | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const end = new Date(`${date}T23:59:59+01:00`);
  if (Number.isNaN(end.getTime())) return null;
  const text = dateFmt.format(new Date(`${date}T00:00:00Z`));
  const days = (end.getTime() - now.getTime()) / (24 * 3600 * 1000);
  if (days < 0) return { label: `Expired ${text}`, state: "expired" };
  return { label: `Expires ${text}`, state: days <= 14 ? "soon" : "ok" };
}

/** Age in whole years from a date of birth, for "Age 34". */
export function ageFrom(dob: string | null, now: Date): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}
