// Pure helpers for the admin Payouts and Fees & settings screens (no database, unit tested).

export const PAYOUT_TABS = ["waiting", "on_hold", "paid", "failed"] as const;
export type PayoutTab = (typeof PAYOUT_TABS)[number];

export const PAYOUT_TAB_LABELS: Record<PayoutTab, string> = {
  waiting: "Waiting",
  on_hold: "On hold",
  paid: "Paid",
  failed: "Failed",
};

export function parsePayoutTab(value: unknown): PayoutTab {
  return typeof value === "string" && (PAYOUT_TABS as readonly string[]).includes(value) ? (value as PayoutTab) : "waiting";
}

export type PayoutAction = "approve" | "hold" | "release" | "retry";
export const PAYOUT_ACTIONS: readonly PayoutAction[] = ["approve", "hold", "release", "retry"];

export type PayoutRow = {
  id: string;
  payeeName: string;
  role: PartnerRole;
  amount: number;
  bankName: string | null;
  accountLast4: string;
  status: "requested" | "on_hold" | "processing" | "completed" | "failed";
  requestedAt: string;
  reviewedAt: string | null;
  reviewerName: string | null;
  note: string | null;
  failureReason: string | null;
  paidAt: string | null;
  reference: string | null;
  isTest: boolean;
  ledgerOk: boolean;
  /** The signed-in admin's own withdrawal: they can't act on it. */
  own: boolean;
};

export type PayoutStats = {
  waitingCount: number;
  waitingAmount: number;
  onHoldCount: number;
  paidThisWeek: number;
  failedCount: number;
  payoutsPaused: boolean;
};

export type PartnerRole = "chef" | "fruit_and_blend" | "rider" | "dietitian";

export const PARTNER_ROLE_LABELS: Record<PartnerRole, string> = {
  chef: "Chef",
  fruit_and_blend: "Vendor",
  rider: "Rider",
  dietitian: "Dietitian",
};

export function partnerRoleLabel(role: string): string {
  return PARTNER_ROLE_LABELS[role as PartnerRole] ?? "Partner";
}

/** "GTBank ••6789", or "••6789" without a bank name. */
export function maskedAccount(bankName: string | null, last4: string): string {
  const tail = last4 ? `••${last4}` : "No account";
  return bankName ? `${bankName} ${tail}` : tail;
}

const PAYOUT_ERRORS: Record<string, string> = {
  not_allowed: "Only finance admins can review payouts.",
  withdrawal_missing: "We couldn't find that withdrawal. It may have been handled already.",
  own_withdrawal: "This is your own withdrawal. Another finance admin needs to review it.",
  wrong_state: "This withdrawal has already moved on. The list has been refreshed.",
  ledger_mismatch: "The amount is more than this partner's released earnings, so it can't be approved. Investigate first.",
  payouts_paused: "Payouts are paused. Switch them back on before approving.",
  note_needed: "Add a short note so the next admin knows why it's on hold.",
};

export function payoutErrorMessage(code: string | null | undefined): string {
  return (code && PAYOUT_ERRORS[code]) || "That didn't work. Please try again.";
}

export function isKnownPayoutError(code: string | null | undefined): boolean {
  return Boolean(code && code in PAYOUT_ERRORS);
}

/** A short line for the row's ledger check. */
export function ledgerCheck(row: Pick<PayoutRow, "ledgerOk" | "status">): { label: string; ok: boolean } | null {
  if (row.status === "completed") return null;
  return row.ledgerOk ? { label: "Matches earnings", ok: true } : { label: "More than balance", ok: false };
}

// Fees & settings -----------------------------------------------------------------------------------

export type Settings = {
  chefRate: number;
  fruitAndBlendRate: number;
  dietitianRate: number;
  /** The rider's share of the delivery fee, in percent. Stored as NutriChef's share (100 − this). */
  riderShare: number;
  /** Commission rows not yet agreed by kobi ("chef", "rider", ...). */
  unconfirmed: string[];
  serviceFee: number;
  serviceFeeIsPercent: boolean;
  deliveryBaseFee: number;
  riderOfferSecs: number;
  alertAfterOffers: number;
  reminderDays: number;
  hideOnExpiry: boolean;
};

export function settingsFromRow(row: Record<string, unknown>): Settings {
  const num = (k: string, fallback: number) => {
    const v = Number(row[k]);
    return Number.isFinite(v) && row[k] !== null ? v : fallback;
  };
  return {
    chefRate: num("chef_rate", 0),
    fruitAndBlendRate: num("fruit_and_blend_rate", 0),
    dietitianRate: num("dietitian_rate", 0),
    riderShare: 100 - num("rider_platform_rate", 0),
    unconfirmed: Array.isArray(row.unconfirmed) ? row.unconfirmed.filter((x): x is string => typeof x === "string") : [],
    serviceFee: num("service_fee", 0),
    serviceFeeIsPercent: row.service_fee_type === "percentage",
    deliveryBaseFee: num("delivery_base_fee", 0),
    riderOfferSecs: num("rider_offer_secs", 25),
    alertAfterOffers: num("alert_after_offers", 4),
    reminderDays: num("reminder_days", 14),
    hideOnExpiry: row.hide_on_expiry !== false,
  };
}

export type SettingsField =
  | "chefRate"
  | "fruitAndBlendRate"
  | "dietitianRate"
  | "riderShare"
  | "serviceFee"
  | "deliveryBaseFee"
  | "riderOfferSecs"
  | "alertAfterOffers"
  | "reminderDays";

export type SettingsErrors = Partial<Record<SettingsField, string>>;

type Rule = { key: string; min: number; max: number; whole: boolean; message: string };

const RULES: Record<SettingsField, Rule> = {
  chefRate: { key: "chef_rate", min: 0, max: 100, whole: false, message: "Enter a percentage from 0 to 100." },
  fruitAndBlendRate: { key: "fruit_and_blend_rate", min: 0, max: 100, whole: false, message: "Enter a percentage from 0 to 100." },
  dietitianRate: { key: "dietitian_rate", min: 0, max: 100, whole: false, message: "Enter a percentage from 0 to 100." },
  riderShare: { key: "rider_share", min: 0, max: 100, whole: false, message: "Enter a percentage from 0 to 100." },
  serviceFee: { key: "service_fee", min: 0, max: 10000, whole: true, message: "Enter an amount from ₦0 to ₦10,000." },
  deliveryBaseFee: { key: "delivery_base_fee", min: 0, max: 20000, whole: true, message: "Enter an amount from ₦0 to ₦20,000." },
  riderOfferSecs: { key: "rider_offer_secs", min: 10, max: 120, whole: true, message: "Enter 10 to 120 seconds." },
  alertAfterOffers: { key: "alert_after_offers", min: 1, max: 20, whole: true, message: "Enter 1 to 20 offers." },
  reminderDays: { key: "reminder_days", min: 1, max: 90, whole: true, message: "Enter 1 to 90 days." },
};

export const SETTINGS_FIELDS = Object.keys(RULES) as SettingsField[];

/** "1,000" or "12.5" typed in a field → a number, or null. */
export function parseNumber(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const clean = raw.replace(/[,\s₦%]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}

/**
 * The form's values → the payload for admin_update_settings, checked field by field.
 * Every field is sent; the database only changes and logs what differs.
 */
export function validateSettings(raw: Partial<Record<SettingsField | "hideOnExpiry" | "confirmRates", unknown>>): {
  payload: Record<string, number | boolean> | null;
  errors: SettingsErrors;
} {
  const errors: SettingsErrors = {};
  const payload: Record<string, number | boolean> = {};
  for (const field of SETTINGS_FIELDS) {
    const rule = RULES[field];
    const value = parseNumber(raw[field]);
    if (value === null || value < rule.min || value > rule.max || (rule.whole && !Number.isInteger(value))) {
      errors[field] = rule.message;
    } else {
      payload[rule.key] = value;
    }
  }
  payload.hide_on_expiry = raw.hideOnExpiry === "on" || raw.hideOnExpiry === true;
  if (raw.confirmRates === "on" || raw.confirmRates === true) payload.confirm_rates = true;
  return Object.keys(errors).length ? { payload: null, errors } : { payload, errors };
}

/** Labels for the change summary and the audit log. */
export const SETTING_LABELS: Record<string, string> = {
  chef_rate: "Chef commission",
  fruit_and_blend_rate: "Fruit & Blend commission",
  dietitian_rate: "Dietitian commission",
  rider_platform_rate: "NutriChef's share of delivery",
  rider_share: "Rider's share",
  unconfirmed: "Unconfirmed rates",
  service_fee: "Customer service fee",
  service_fee_type: "Service fee type",
  delivery_base_fee: "Base delivery fee",
  rider_offer_secs: "Time to accept an offer",
  alert_after_offers: "Alert admin after",
  reminder_days: "Remind owners before expiry",
  hide_on_expiry: "Hide store when documents expire",
};

export const ADMIN_ROLE_LABELS: Record<string, string> = {
  super_admin: "Owner",
  operations: "Operations",
  verification: "Verification",
  finance: "Finance",
  support: "Support",
};

/** What each admin role may do, shown beside the role on the team list. */
export const ADMIN_ROLE_NOTES: Record<string, string> = {
  super_admin: "Everything",
  operations: "Orders, dispatch and customers · can't change fees",
  verification: "Applications and documents",
  finance: "Payouts · can't change settings here",
  support: "Orders and customers · read only",
};

export const GRANTABLE_ADMIN_ROLES = ["operations", "verification", "finance", "support", "super_admin"] as const;
export type GrantableAdminRole = (typeof GRANTABLE_ADMIN_ROLES)[number];

const TEAM_ERRORS: Record<string, string> = {
  not_allowed: "Only an owner (super admin) can change the admin team.",
  account_missing: "No NutriChef account uses that email. Ask them to sign up first, then add them.",
  own_account: "You can't change your own admin role.",
  last_super_admin: "NutriChef needs at least one owner. Make someone else an owner first.",
  admin_missing: "That person isn't an admin any more.",
};

export function teamErrorMessage(code: string | null | undefined): string {
  return (code && TEAM_ERRORS[code]) || "That didn't work. Please try again.";
}

export function isKnownTeamError(code: string | null | undefined): boolean {
  return Boolean(code && code in TEAM_ERRORS);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
