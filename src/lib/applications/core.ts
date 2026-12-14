// Partner applications (chef, Fruit & Blend vendor, rider, dietitian): steps, fields, documents and
// checks. Pure, so pages, actions and tests share it. Stored in public.role_applications:
// shared columns (full_name, phone, ...) plus role answers in `details` and file records in `documents`.
import { normaliseNigerianPhone, isValidEmail } from "@/lib/auth/methods";
import type { ApplicableRole } from "@/lib/roles";

export type StepId = "details" | "work" | "documents" | "payout";
export const STEP_ORDER: readonly StepId[] = ["details", "work", "documents", "payout"];

export type FieldDef = {
  name: string;
  label: string;
  kind: "text" | "textarea" | "number" | "select";
  required?: boolean;
  placeholder?: string;
  hint?: string;
  max?: number;
  options?: readonly { id: string; label: string }[];
};

export type DocumentDef = {
  kind: string;
  label: string;
  /** How many files: 1 for a certificate, up to 4 for kitchen photos. */
  max: number;
  /** Files needed before sending. */
  min: number;
  photosOnly?: boolean;
  /** Ask for the expiry date (certificates, licences). */
  expires?: boolean;
};

export type RoleForm = {
  /** "Chef application" */
  title: string;
  /** Label of step 2 on the step bars: Kitchen, Shop, Vehicle, Licence. */
  workStep: string;
  workHeading: string;
  workFields: FieldDef[];
  documents: DocumentDef[];
  /** Review timeline on the "Application sent" screen. */
  approvedStep: string;
  liveStep: { title: string; detail: string };
  sentDetail: string;
};

export const VEHICLES = [
  { id: "bike", label: "Motorbike" },
  { id: "bicycle", label: "Bicycle" },
  { id: "car", label: "Car" },
] as const;

const ID_CARD: DocumentDef = { kind: "id_card", label: "ID card (NIN slip, voter's card or passport)", max: 1, min: 1 };

export const ROLE_FORMS: Record<ApplicableRole, RoleForm> = {
  chef: {
    title: "Chef application",
    workStep: "Kitchen",
    workHeading: "About your kitchen",
    workFields: [
      { name: "kitchen_name", label: "Kitchen name", kind: "text", required: true, placeholder: "Mama Ada's Kitchen", max: 60 },
      { name: "operating_location", label: "Where is your kitchen?", kind: "text", required: true, placeholder: "e.g. Surulere, Lagos", max: 80 },
      { name: "cuisines", label: "What do you cook?", kind: "text", required: true, placeholder: "Nigerian soups, rice dishes, grills", max: 120 },
      { name: "years_experience", label: "Years cooking for others", kind: "number", max: 60 },
      { name: "about", label: "Tell customers about your food", kind: "textarea", max: 400 },
    ],
    documents: [
      ID_CARD,
      { kind: "food_handler_certificate", label: "Food handler's health certificate", max: 1, min: 1, expires: true },
      { kind: "kitchen_photos", label: "Kitchen photos", max: 4, min: 2, photosOnly: true },
    ],
    approvedStep: "Kitchen approved",
    liveStep: { title: "Your store goes live", detail: 'Add your menu, then switch on "Open for orders"' },
    sentDetail: "We're checking your documents. We'll message you as soon as your kitchen is approved.",
  },
  fruit_and_blend: {
    title: "Fruit & Blend application",
    workStep: "Shop",
    workHeading: "About your shop",
    workFields: [
      { name: "shop_name", label: "Shop name", kind: "text", required: true, placeholder: "Fresh Squeeze Lekki", max: 60 },
      { name: "operating_location", label: "Where do you prepare orders?", kind: "text", required: true, placeholder: "e.g. Lekki Phase 1, Lagos", max: 80 },
      { name: "products", label: "What do you sell?", kind: "text", required: true, placeholder: "Smoothies, juices, fruit bowls", max: 120 },
      { name: "about", label: "Tell customers about your blends", kind: "textarea", max: 400 },
    ],
    documents: [
      ID_CARD,
      { kind: "food_handler_certificate", label: "Food handler's health certificate", max: 1, min: 1, expires: true },
      { kind: "shop_photos", label: "Photos of where you prepare", max: 4, min: 2, photosOnly: true },
    ],
    approvedStep: "Shop approved",
    liveStep: { title: "Your shop goes live", detail: "Add your products and stock, then open for orders" },
    sentDetail: "We're checking your documents. We'll message you as soon as your shop is approved.",
  },
  rider: {
    title: "Rider application",
    workStep: "Vehicle",
    workHeading: "Your vehicle",
    workFields: [
      { name: "vehicle_type", label: "What do you ride?", kind: "select", required: true, options: VEHICLES },
      { name: "plate_number", label: "Plate number", kind: "text", hint: "Leave empty for a bicycle", placeholder: "LND 123 AB", max: 15 },
      { name: "operating_location", label: "Where do you want to ride?", kind: "text", required: true, placeholder: "e.g. Yaba, Surulere, Ikeja", max: 80 },
    ],
    documents: [
      ID_CARD,
      { kind: "drivers_licence", label: "Rider's or driver's licence", max: 1, min: 0, expires: true },
      { kind: "vehicle_photo", label: "Photo of your vehicle", max: 1, min: 1, photosOnly: true },
    ],
    approvedStep: "Rider approved",
    liveStep: { title: "Start taking trips", detail: "Go online in the rider app to get delivery offers" },
    sentDetail: "We're checking your documents. We'll message you as soon as you're approved to ride.",
  },
  dietitian: {
    title: "Dietitian application",
    workStep: "Licence",
    workHeading: "Your practice",
    workFields: [
      { name: "licence_number", label: "Licence number", kind: "text", required: true, placeholder: "DRCN registration number", max: 40 },
      { name: "licensing_authority", label: "Licensing body", kind: "text", required: true, placeholder: "Dietitians Registration Council of Nigeria", max: 80 },
      { name: "years_experience", label: "Years in practice", kind: "number", required: true, max: 60 },
      { name: "specialisations", label: "What do you help with?", kind: "text", placeholder: "Diabetes, weight management, pregnancy", max: 160 },
      { name: "operating_location", label: "Where are you based?", kind: "text", required: true, placeholder: "e.g. Ikeja, Lagos", max: 80 },
    ],
    documents: [
      ID_CARD,
      { kind: "practising_licence", label: "Current practising licence", max: 1, min: 1, expires: true },
      { kind: "qualification", label: "Degree or qualification certificate", max: 1, min: 1 },
    ],
    approvedStep: "Licence verified",
    liveStep: { title: "Start taking bookings", detail: "Set your hours and fee, then open your calendar" },
    sentDetail: "We're checking your licence and documents. We'll message you as soon as you're approved.",
  },
};

export function stepLabels(role: ApplicableRole): string[] {
  return ["Details", ROLE_FORMS[role].workStep, "Documents", "Payout"];
}

export function stepFromParam(value: unknown): StepId {
  return STEP_ORDER.includes(value as StepId) ? (value as StepId) : "details";
}

export function nextStep(step: StepId): StepId | null {
  const i = STEP_ORDER.indexOf(step);
  return STEP_ORDER[i + 1] ?? null;
}

export function previousStep(step: StepId): StepId | null {
  const i = STEP_ORDER.indexOf(step);
  return i > 0 ? STEP_ORDER[i - 1] : null;
}

// Stored record --------------------------------------------------------------------------

export type StoredDocument = {
  kind: string;
  label: string;
  path: string;
  name: string;
  size: number;
  uploaded_at: string;
  expires_at: string | null;
};

/** Keep only well-formed document records (the column is free-form JSON). */
export function parseDocuments(value: unknown): StoredDocument[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (d): d is StoredDocument =>
      !!d && typeof d === "object" && typeof d.kind === "string" && typeof d.path === "string" && typeof d.name === "string",
  );
}

export function parseDetails(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string") out[k] = v;
    else if (typeof v === "number") out[k] = String(v);
  }
  return out;
}

// Checks -------------------------------------------------------------------------------

export type FormErrors = Record<string, string>;

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().replace(/\s+/g, " ").slice(0, max) : "";

/** Step 1: name, phone, email, date of birth, home address. */
export function validateDetails(raw: Record<string, unknown>, today: Date) {
  const errors: FormErrors = {};
  const value = {
    full_name: clean(raw.full_name, 80),
    phone: clean(raw.phone, 20),
    email: clean(raw.email, 120).toLowerCase(),
    date_of_birth: clean(raw.date_of_birth, 10),
    address: clean(raw.address, 200),
  };
  if (value.full_name.split(" ").filter(Boolean).length < 2) errors.full_name = "Enter your first and last name, as on your ID.";
  const phone = normaliseNigerianPhone(value.phone);
  if (!phone) errors.phone = "Enter a Nigerian phone number, e.g. 0803 123 4567.";
  else value.phone = phone;
  if (value.email && !isValidEmail(value.email)) errors.email = "Enter a valid email address, or leave it empty.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date_of_birth)) {
    errors.date_of_birth = "Enter your date of birth.";
  } else {
    const dob = new Date(`${value.date_of_birth}T00:00:00Z`);
    const age = (today.getTime() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (Number.isNaN(age) || age < 18 || age > 100) errors.date_of_birth = "You must be 18 or over to work with NutriChef.";
  }
  if (value.address.length < 8) errors.address = "Enter your home address with the house number.";
  return { value, errors };
}

/** Step 2: the role's own questions. Numbers stay strings in `details` until read. */
export function validateWork(role: ApplicableRole, raw: Record<string, unknown>) {
  const errors: FormErrors = {};
  const value: Record<string, string> = {};
  for (const f of ROLE_FORMS[role].workFields) {
    let v = clean(raw[f.name], f.kind === "textarea" ? (f.max ?? 400) : (f.max ?? 120));
    if (f.kind === "number" && v) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > (f.max ?? 60)) {
        errors[f.name] = "Enter a whole number of years.";
        continue;
      }
      v = String(n);
    }
    if (f.kind === "select" && v && !f.options?.some((o) => o.id === v)) v = "";
    if (f.required && !v) {
      errors[f.name] = f.kind === "select" ? "Choose one." : "This is needed for your application.";
      continue;
    }
    if (v) value[f.name] = v;
  }
  if (role === "rider" && value.vehicle_type && value.vehicle_type !== "bicycle" && !value.plate_number) {
    errors.plate_number = "Enter your plate number.";
  }
  return { value, errors };
}

/** Step 4: where to pay earnings. Account number is the 10-digit NUBAN. */
export function validatePayout(raw: Record<string, unknown>) {
  const errors: FormErrors = {};
  const value = {
    bank_name: clean(raw.bank_name, 60),
    account_number: clean(raw.account_number, 20).replace(/\s/g, ""),
    account_name: clean(raw.account_name, 80),
  };
  if (!value.bank_name) errors.bank_name = "Enter your bank.";
  if (!/^\d{10}$/.test(value.account_number)) errors.account_number = "Enter the 10-digit account number.";
  if (value.account_name.length < 3) errors.account_name = "Enter the name on the account.";
  if (raw.agree !== "on" && raw.agree !== true) errors.agree = "Please confirm to send your application.";
  return { value, errors };
}

/** Documents still needed before the application can be sent, as labels. */
export function missingDocuments(role: ApplicableRole, docs: StoredDocument[]): string[] {
  return ROLE_FORMS[role].documents
    .filter((d) => docs.filter((x) => x.kind === d.kind).length < d.min)
    .map((d) => d.label);
}

/** What else is missing before sending: empty required answers, documents and payout. */
export function readyToSend(
  role: ApplicableRole,
  app: {
    full_name: string;
    phone: string;
    date_of_birth: string | null;
    address: string | null;
    details: Record<string, string>;
    documents: StoredDocument[];
  },
): string[] {
  const missing: string[] = [];
  if (!app.full_name || !app.phone || !app.date_of_birth || !app.address) missing.push("Your details");
  const work = validateWork(role, app.details);
  if (Object.keys(work.errors).length) missing.push(`${ROLE_FORMS[role].workStep} details`);
  missing.push(...missingDocuments(role, app.documents));
  return missing;
}

// Uploads ------------------------------------------------------------------------------

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const DOCUMENT_TYPES = [...PHOTO_TYPES, "application/pdf"];

export function documentDef(role: ApplicableRole, kind: string): DocumentDef | null {
  return ROLE_FORMS[role].documents.find((d) => d.kind === kind) ?? null;
}

/** Storage path for an upload: <user id>/applications/<application id>/<kind>-<random>.<ext> */
export function documentFolder(userId: string, applicationId: string) {
  return `${userId}/applications/${applicationId}/`;
}

/** Is this a path the applicant may attach: inside their own application folder, plain name only. */
export function isOwnDocumentPath(path: unknown, userId: string, applicationId: string, kind: string): path is string {
  if (typeof path !== "string") return false;
  const folder = documentFolder(userId, applicationId);
  if (!path.startsWith(folder)) return false;
  const file = path.slice(folder.length);
  return new RegExp(`^${kind}-[a-z0-9]{8,40}\\.(jpg|jpeg|png|webp|pdf)$`).test(file);
}

export function extensionFor(type: string): string | null {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as Record<string, string>)[type] ?? null;
}

export function formatBytes(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

/** Statuses where the applicant may still change answers. */
export const EDITABLE_STATUSES = ["draft", "more_information_required"] as const;
export function isEditable(status: string): boolean {
  return (EDITABLE_STATUSES as readonly string[]).includes(status);
}

// Review timeline ("Application sent") ------------------------------------------------------

export type ReviewStep = { title: string; detail?: string; state: "done" | "current" | "upcoming" };

const lagosTime = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true });
const lagosDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" });
const lagosDate = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short" });

/** "Today, 5:42 PM" or "12 Dec, 5:42 PM", in Lagos time. */
export function sentAtLabel(iso: string | null, now: Date): string | undefined {
  if (!iso) return undefined;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return undefined;
  const time = lagosTime.format(at).replace(/\s?([ap])\.?m\.?$/i, (_, p: string) => ` ${p.toUpperCase()}M`);
  const day = lagosDay.format(at) === lagosDay.format(now) ? "Today" : lagosDate.format(at);
  return `${day}, ${time}`;
}

/** Where the application is in the review, as four steps. */
export function reviewSteps(role: ApplicableRole, status: string, submittedAt: string | null, now = new Date()): ReviewStep[] {
  const form = ROLE_FORMS[role];
  const approved = status === "approved" || status === "activated";
  const live = status === "activated";
  const closed = status === "rejected" || status === "expired" || status === "suspended";
  const checkDetail =
    status === "more_information_required"
      ? "We need more from you"
      : closed
        ? "Not approved"
        : approved
          ? undefined
          : "Usually within a few working days";
  return [
    { title: "Application submitted", detail: sentAtLabel(submittedAt, now), state: "done" },
    { title: "Documents check", detail: checkDetail, state: approved ? "done" : closed ? "upcoming" : "current" },
    { title: form.approvedStep, state: approved ? "done" : "upcoming" },
    { title: form.liveStep.title, detail: form.liveStep.detail, state: live ? "done" : approved ? "current" : "upcoming" },
  ];
}
