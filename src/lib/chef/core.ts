// Chef dashboard: how each kitchen order is grouped and labelled, prep progress, the response
// countdown, earnings sums, verification document states, opening hours and dish validation.
// Pure, so unit tested.

import type { Tone } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/tracking/core";

// Order tabs ---------------------------------------------------------------------------------

export type KitchenTab = "new" | "preparing" | "ready" | "done";
export const KITCHEN_TABS: readonly KitchenTab[] = ["new", "preparing", "ready", "done"];

export const TAB_LABEL: Record<KitchenTab, string> = { new: "New", preparing: "Preparing", ready: "Ready", done: "Done" };

/** Which tab an order sits under. Unpaid orders never reach the kitchen, so they have no tab. */
export function tabFor(status: OrderStatus): KitchenTab | null {
  switch (status) {
    case "pending_payment":
      return null;
    case "paid":
    case "awaiting_chef":
      return "new";
    case "accepted":
    case "preparing":
      return "preparing";
    case "ready_for_pickup":
    case "rider_assigned":
      return "ready";
    default:
      return "done";
  }
}

export function isKitchenTab(value: unknown): value is KitchenTab {
  return typeof value === "string" && (KITCHEN_TABS as readonly string[]).includes(value);
}

export const TAB_STATUSES: Record<KitchenTab, OrderStatus[]> = {
  new: ["paid", "awaiting_chef"],
  preparing: ["accepted", "preparing"],
  ready: ["ready_for_pickup", "rider_assigned"],
  done: ["picked_up", "arriving", "delivered", "cancelled", "disputed", "refunded"],
};

// Timing ---------------------------------------------------------------------------------------

/** Minutes until the order should be ready; negative when late. Rounded up so "0 min" never shows early. */
export function minutesLeft(readyBy: Date | null, now: Date): number | null {
  if (!readyBy) return null;
  return Math.ceil((readyBy.getTime() - now.getTime()) / 60_000);
}

/** How far through its prep time an order is, 0 to 1. */
export function prepProgress(acceptedAt: Date | null, readyBy: Date | null, now: Date): number {
  if (!acceptedAt || !readyBy) return 0;
  const total = readyBy.getTime() - acceptedAt.getTime();
  if (total <= 0) return 1;
  return Math.max(0, Math.min(1, (now.getTime() - acceptedAt.getTime()) / total));
}

/** When the kitchen must answer a new order by. */
export function respondBy(notifiedAt: Date | null, windowMins: number): Date | null {
  return notifiedAt ? new Date(notifiedAt.getTime() + windowMins * 60_000) : null;
}

/** "2:40" for the countdown; "0:00" once it has run out. */
export function formatCountdown(msLeft: number): string {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The pill on a kitchen order card: "Preparing · 12 min left", "Ready · rider 4 min away". */
export function kitchenBadge(
  status: OrderStatus,
  { minutes, riderName }: { minutes?: number | null; riderName?: string | null } = {},
): { label: string; tone: Tone } {
  switch (status) {
    case "paid":
    case "awaiting_chef":
      return { label: "New", tone: "attention" };
    case "accepted":
    case "preparing":
      if (minutes == null) return { label: "Preparing", tone: "warning" };
      if (minutes < 0) return { label: `Running ${-minutes} min late`, tone: "danger" };
      return { label: `Preparing · ${minutes} min left`, tone: "warning" };
    case "ready_for_pickup":
      return { label: "Ready · finding a rider", tone: "success" };
    case "rider_assigned":
      return { label: riderName ? "Ready · rider on the way" : "Ready · rider assigned", tone: "success" };
    case "picked_up":
    case "arriving":
      return { label: "Picked up", tone: "success" };
    case "delivered":
      return { label: "Delivered", tone: "success" };
    case "cancelled":
      return { label: "Cancelled", tone: "danger" };
    case "refunded":
      return { label: "Refunded", tone: "danger" };
    case "disputed":
      return { label: "With support", tone: "info" };
    default:
      return { label: "Unknown", tone: "neutral" };
  }
}

/** Only the first name of the customer reaches the kitchen screen. */
export function firstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first ? first.slice(0, 24) : "Customer";
}

/** "#NC-1043" from "NC-1043". */
export function orderLabel(orderNumber: string): string {
  return `#${orderNumber}`;
}

// Order actions ----------------------------------------------------------------------------------

export const DECLINE_REASONS = ["Too busy right now", "Out of an ingredient", "Closing soon"] as const;
export const VENDOR_DECLINE_REASONS = ["Too busy right now", "Out of a fruit", "Closing soon"] as const;

/** Chef kitchens and Fruit & Blend shops share the order screens. */
export type KitchenKind = "chef" | "fruit_and_blend";

const ACTION_MESSAGES: Record<string, string> = {
  order_missing: "This order isn't in your kitchen.",
  ingredient_missing: "That ingredient isn't in your shop.",
  bad_amount: "That amount can't be used.",
  order_not_new: "This order has already been answered.",
  order_not_preparing: "Accept the order before marking it ready.",
  not_signed_in: "Please sign in again.",
};

export function actionMessage(code: string | null | undefined): string {
  return (code && ACTION_MESSAGES[code]) || "Something went wrong. Please try again.";
}

export function isKnownActionError(code: string): boolean {
  return code in ACTION_MESSAGES;
}

// Money -------------------------------------------------------------------------------------------

/** The chef's share of the food subtotal after the commission, as the database works it out. */
export function chefShare(subtotal: number, ratePercent: number): number {
  const fee = Math.round(subtotal * ratePercent) / 100;
  return Math.round((subtotal - fee) * 100) / 100;
}

/** "10%" or "12.5%". */
export function formatRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate : rate.toFixed(1).replace(/\.0$/, "")}%`;
}

export type LedgerEntry = {
  id: string;
  orderNumber: string | null;
  net: number;
  paid: number;
  feeRate: number | null;
  status: "holding" | "eligible" | "paid" | "reversed";
  isTest: boolean;
  createdAt: string;
};

export type Withdrawal = {
  id: string;
  amount: number;
  /** requested and on_hold wait for a finance admin; processing is approved and on its way. */
  status: "requested" | "on_hold" | "processing" | "completed" | "failed";
  createdAt: string;
};

/** Withdrawals still holding money back from the available balance. */
export function isOpenWithdrawal(w: Pick<Withdrawal, "status">): boolean {
  return w.status === "requested" || w.status === "on_hold" || w.status === "processing";
}

export type EarningsSummary = {
  /** Real (not test) earnings released after delivery and not yet paid out or being paid out. */
  available: number;
  /** The chef's share of orders accepted but not yet delivered. */
  pending: number;
  /** Earnings from test orders: shown, never withdrawable. */
  test: number;
};

export function earningsSummary(entries: LedgerEntry[], withdrawals: Withdrawal[], pendingSubtotals: number[], rate: number): EarningsSummary {
  const released = entries
    .filter((e) => !e.isTest && e.status === "eligible")
    .reduce((sum, e) => sum + Math.max(0, e.net - e.paid), 0);
  const processing = withdrawals.filter(isOpenWithdrawal).reduce((sum, w) => sum + w.amount, 0);
  return {
    available: Math.max(0, round2(released - processing)),
    pending: round2(pendingSubtotals.reduce((sum, s) => sum + chefShare(s, rate), 0)),
    test: round2(entries.filter((e) => e.isTest && e.status !== "reversed").reduce((sum, e) => sum + e.net, 0)),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// Lagos is UTC+1 all year (no daylight saving).
const LAGOS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in Lagos at the start of `now`'s day, as a real instant. */
export function startOfLagosDay(now: Date): Date {
  const local = now.getTime() + LAGOS_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - LAGOS_OFFSET_MS);
}

/** Midnight in Lagos at the start of this week (Monday). */
export function startOfLagosWeek(now: Date): Date {
  const day = startOfLagosDay(now);
  const weekday = new Date(day.getTime() + LAGOS_OFFSET_MS).getUTCDay(); // 0 Sunday
  return new Date(day.getTime() - ((weekday + 6) % 7) * DAY_MS);
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Earnings per day this week (Mon..Sun, Lagos time), test orders included only when asked. */
export function weekBars(entries: LedgerEntry[], now: Date, { includeTest }: { includeTest: boolean }): { day: string; amount: number; isToday: boolean }[] {
  const start = startOfLagosWeek(now).getTime();
  const todayIndex = Math.floor((startOfLagosDay(now).getTime() - start) / DAY_MS);
  const sums = WEEKDAYS.map(() => 0);
  for (const e of entries) {
    if (e.status === "reversed" || (e.isTest && !includeTest)) continue;
    const i = Math.floor((new Date(e.createdAt).getTime() - start) / DAY_MS);
    if (i >= 0 && i < 7) sums[i] += e.net;
  }
  return WEEKDAYS.map((day, i) => ({ day, amount: round2(sums[i]), isToday: i === todayIndex }));
}

/** "Today", "Mon", "12 Dec" for a transaction row. */
export function shortWhen(when: Date, now: Date): string {
  const today = startOfLagosDay(now).getTime();
  const t = when.getTime();
  if (t >= today) return "Today";
  if (t >= today - DAY_MS) return "Yesterday";
  if (t >= today - 6 * DAY_MS) return new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Africa/Lagos" }).format(when);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(when);
}

/** "4:55 PM" in Lagos time. */
export function clockTime(when: Date): string {
  return new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" })
    .format(when)
    .toUpperCase();
}

/** "Bank ••1234" */
export function maskedAccount(accountNumber: string | null | undefined, bankName?: string | null): string | null {
  const digits = (accountNumber ?? "").replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `${bankName?.trim() || "Bank"} ••${digits.slice(-4)}`;
}

// Verification documents -------------------------------------------------------------------------

export type DocumentRecord = {
  kind: string;
  status: "submitted" | "approved" | "rejected" | "expired";
  expiresAt: string | null;
  reviewNote: string | null;
  createdAt: string;
};

export type DocumentState = "approved" | "expiring" | "expired" | "pending" | "rejected" | "missing";

/** How soon before expiry the chef is warned. */
export const EXPIRY_WARNING_DAYS = 30;

/**
 * Where one required document stands, from all the rows of that kind (newest first is not assumed).
 * A newer upload waiting for review is "pending" even if an older one is still approved, but the
 * older approval keeps counting until it expires, so the warning stays until the new one is approved.
 */
export function documentState(records: DocumentRecord[], today: Date): { state: DocumentState; daysLeft: number | null; note: string | null } {
  if (!records.length) return { state: "missing", daysLeft: null, note: null };
  const sorted = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = sorted[0];
  const approved = sorted.find((r) => r.status === "approved" && !isPast(r.expiresAt, today));
  const daysLeft = approved?.expiresAt ? daysUntil(approved.expiresAt, today) : null;

  if (latest.status === "submitted") {
    return { state: "pending", daysLeft, note: approved ? "New upload waiting for review" : null };
  }
  if (latest.status === "rejected") return { state: "rejected", daysLeft, note: latest.reviewNote };
  if (!approved) return { state: "expired", daysLeft: null, note: null };
  if (daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS) return { state: "expiring", daysLeft, note: null };
  return { state: "approved", daysLeft, note: null };
}

function daysUntil(date: string, today: Date): number {
  const end = Date.parse(`${date}T00:00:00Z`);
  const start = Date.parse(`${new Date(today.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.round((end - start) / DAY_MS);
}

function isPast(date: string | null, today: Date): boolean {
  return date !== null && daysUntil(date, today) < 0;
}

export const DOCUMENT_STATE_LABEL: Record<DocumentState, { label: string; tone: "muted" | "attention" | "danger" | "success" }> = {
  approved: { label: "Approved", tone: "muted" },
  expiring: { label: "Expiring", tone: "attention" },
  expired: { label: "Expired", tone: "danger" },
  pending: { label: "In review", tone: "muted" },
  rejected: { label: "Not accepted", tone: "danger" },
  missing: { label: "Needed", tone: "danger" },
};

// Opening hours ----------------------------------------------------------------------------------

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
const DAY_LABEL: Record<Day, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
export const DAY_NAMES = DAY_LABEL;

/** "10am", "8:30pm" from "10:00:00". */
export function formatHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, "0")}${suffix}` : `${hour}${suffix}`;
}

/** "Mon–Sat, 10am–8pm", "Every day, 9am–9pm", "Mon, Wed, Fri, 10am–8pm". null when not set. */
export function formatOpeningHours(days: string[], opensAt: string | null, closesAt: string | null): string | null {
  const set = DAYS.filter((d) => days.includes(d));
  if (!set.length || !opensAt || !closesAt) return null;
  const hours = `${formatHour(opensAt)}–${formatHour(closesAt)}`;
  if (set.length === 7) return `Every day, ${hours}`;
  const idx = set.map((d) => DAYS.indexOf(d));
  const consecutive = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  const dayText = consecutive && set.length > 2 ? `${DAY_LABEL[set[0]]}–${DAY_LABEL[set[set.length - 1]]}` : set.map((d) => DAY_LABEL[d]).join(", ");
  return `${dayText}, ${hours}`;
}

export type HoursInput = { days: string[]; opensAt: string; closesAt: string };

export function validateHours(input: HoursInput): { value: { opening_days: Day[]; opens_at: string | null; closes_at: string | null } | null; error: string | null } {
  const days = DAYS.filter((d) => input.days.includes(d));
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!days.length) return { value: { opening_days: [], opens_at: null, closes_at: null }, error: null };
  if (!time.test(input.opensAt) || !time.test(input.closesAt)) return { value: null, error: "Choose an opening and a closing time." };
  if (input.closesAt <= input.opensAt) return { value: null, error: "Closing time must be after opening time." };
  return { value: { opening_days: days, opens_at: input.opensAt, closes_at: input.closesAt }, error: null };
}

// Dishes ---------------------------------------------------------------------------------------------

export const DISH_CATEGORIES = ["Rice dishes", "Soups & swallow", "Breakfast", "Grills", "Healthy bowls", "Snacks", "Drinks"] as const;

export type DishInput = Record<string, string | undefined>;
export type DishValue = {
  name: string;
  description: string | null;
  price: number;
  category: string | null;
  calories: number | null;
  prep_minutes: number | null;
  stock_quantity: number | null;
  is_available: boolean;
};
export type DishErrors = Partial<Record<keyof DishValue, string>>;

const clean = (v: string | undefined, max: number) => (v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function wholeNumber(v: string | undefined): number | null | "bad" {
  const s = (v ?? "").replace(/[,\s₦]/g, "");
  if (!s) return null;
  if (!/^\d+$/.test(s)) return "bad";
  return Number(s);
}

export function validateDish(input: DishInput): { value: DishValue | null; errors: DishErrors } {
  const errors: DishErrors = {};
  const name = clean(input.name, 80);
  if (name.length < 2) errors.name = "Give the dish a name.";
  const description = clean(input.description, 300) || null;
  const category = clean(input.category, 40) || null;

  const price = wholeNumber(input.price);
  if (price === null || price === "bad") errors.price = "Enter the price in naira, e.g. 4500.";
  else if (price < 100 || price > 500_000) errors.price = "Price must be between ₦100 and ₦500,000.";

  const calories = wholeNumber(input.calories);
  if (calories === "bad" || (typeof calories === "number" && calories > 5000)) errors.calories = "Enter calories as a number up to 5,000.";

  const prep = wholeNumber(input.prep_minutes);
  if (prep === "bad" || (typeof prep === "number" && (prep < 5 || prep > 240))) errors.prep_minutes = "Prep time must be 5 to 240 minutes.";

  const stock = wholeNumber(input.stock_quantity);
  if (stock === "bad" || (typeof stock === "number" && stock > 999)) errors.stock_quantity = "Enter how many you can make, up to 999, or leave it empty.";

  if (Object.keys(errors).length) return { value: null, errors };
  return {
    value: {
      name,
      description,
      price: price as number,
      category,
      calories: calories as number | null,
      prep_minutes: prep as number | null,
      stock_quantity: stock as number | null,
      is_available: input.is_available === "on" || input.is_available === "true",
    },
    errors,
  };
}

/** "₦4,500 · 620 kcal · 25 min prep" without the price (the caller formats money). */
export function dishFacts(d: { calories: number | null; prep_minutes: number | null }): string[] {
  const facts: string[] = [];
  if (d.calories) facts.push(`${new Intl.NumberFormat("en-NG").format(d.calories)} kcal`);
  if (d.prep_minutes) facts.push(`${d.prep_minutes} min prep`);
  return facts;
}

/** A dish photo URL the chef may save: our public-media bucket, in their own dishes folder. */
export function isOwnDishPhoto(url: string, supabaseUrl: string, userId: string): boolean {
  const prefix = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/public-media/${userId}/dishes/`;
  if (!url.startsWith(prefix)) return false;
  return /^[a-z0-9]{8,40}\.(jpg|jpeg|png|webp)$/.test(url.slice(prefix.length));
}

/** Storage path for a verification upload: <user id>/verification/<kind>-<random>.<ext> */
export function isOwnVerificationPath(path: unknown, userId: string, kind: string): path is string {
  if (typeof path !== "string") return false;
  const folder = `${userId}/verification/`;
  if (!path.startsWith(folder)) return false;
  return new RegExp(`^${kind}-[a-z0-9]{8,40}\\.(jpg|jpeg|png|webp|pdf)$`).test(path.slice(folder.length));
}
