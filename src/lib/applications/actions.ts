"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { Json } from "@/lib/supabase/database.types";
import { checkAccess } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { APPLY_COPY, isApplicableRole, isAppRole, type ApplicableRole } from "@/lib/roles";
import {
  DOCUMENT_TYPES,
  MAX_FILE_BYTES,
  PHOTO_TYPES,
  documentDef,
  documentFolder,
  isEditable,
  isOwnDocumentPath,
  readyToSend,
  validateDetails,
  validatePayout,
  validateWork,
  type FormErrors,
  type StoredDocument,
} from "./core";
import { getApplication } from "./server";

type JsonValue = NonNullable<Json>;

export type StepFormState = { message: string | null; errors: FormErrors; values: Record<string, string> };

function roleOf(value: string): ApplicableRole {
  if (!isAppRole(value) || !isApplicableRole(value)) throw new Error("Unknown role.");
  return value;
}

function stepUrl(role: ApplicableRole, step: string) {
  return `/apply/${APPLY_COPY[role].slug}?step=${step}`;
}

function formValues(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v.slice(0, 400);
  return out;
}

async function signedIn() {
  const access = await checkAccess("customer");
  return access.ok ? access.session : null;
}

/** Step 1, Details: starts the application as a draft, or updates it. */
export async function saveDetailsStep(roleValue: string, _prev: StepFormState, form: FormData): Promise<StepFormState> {
  const role = roleOf(roleValue);
  const session = await signedIn();
  if (!session) return { message: "Please sign in again.", errors: {}, values: {} };
  const values = formValues(form);
  const { value, errors } = validateDetails(values, new Date());
  if (Object.keys(errors).length) return { message: null, errors, values };

  if (session.roles.includes(role)) return { message: "You already have this role.", errors: {}, values };
  const current = await getApplication(session.userId, role);
  const supabase = await createClient();
  const row = { ...value, email: value.email || null, state: "Lagos" };

  if (current && isEditable(current.status)) {
    const { error } = await supabase.from("role_applications").update(row).eq("id", current.id);
    if (error) return failed("saveDetailsStep update", error, values);
  } else if (!current || current.status === "rejected" || current.status === "expired") {
    const { error } = await supabase.from("role_applications").insert({ role, ...row });
    if (error) return failed("saveDetailsStep insert", error, values);
  } else {
    redirect(`/apply/${APPLY_COPY[role].slug}/sent`);
  }
  redirect(stepUrl(role, "work"));
}

/** Step 2: the role's own questions (kitchen, shop, vehicle or licence). */
export async function saveWorkStep(roleValue: string, _prev: StepFormState, form: FormData): Promise<StepFormState> {
  const role = roleOf(roleValue);
  const session = await signedIn();
  if (!session) return { message: "Please sign in again.", errors: {}, values: {} };
  const values = formValues(form);
  const { value, errors } = validateWork(role, values);
  if (Object.keys(errors).length) return { message: null, errors, values };

  const current = await getApplication(session.userId, role);
  if (!current || !isEditable(current.status)) redirect(stepUrl(role, "details"));
  const supabase = await createClient();
  const details = await rawDetails(current.id);
  const { error } = await supabase
    .from("role_applications")
    .update({
      details: { ...details, ...value } as JsonValue,
      operating_location: value.operating_location ?? null,
      vehicle_type: role === "rider" ? (value.vehicle_type as "bike" | "bicycle" | "car") : null,
    })
    .eq("id", current.id);
  if (error) return failed("saveWorkStep", error, values);
  redirect(stepUrl(role, "documents"));
}

/** Step 4: payout account and agreement, then send the application for review. */
export async function submitApplication(roleValue: string, _prev: StepFormState, form: FormData): Promise<StepFormState> {
  const role = roleOf(roleValue);
  const session = await signedIn();
  if (!session) return { message: "Please sign in again.", errors: {}, values: {} };
  const values = formValues(form);
  const { value, errors } = validatePayout(values);
  if (Object.keys(errors).length) return { message: null, errors, values };

  const current = await getApplication(session.userId, role);
  if (!current || !isEditable(current.status)) redirect(stepUrl(role, "details"));

  const supabase = await createClient();
  const details = await rawDetails(current.id);
  const saved = await supabase
    .from("role_applications")
    .update({
      details: { ...details, payout: value } as JsonValue,
      agreements: [{ kind: "partner_terms", accepted_at: new Date().toISOString() }] as JsonValue,
    })
    .eq("id", current.id);
  if (saved.error) return failed("submitApplication save", saved.error, values);

  const missing = readyToSend(role, {
    full_name: current.fullName,
    phone: current.phone,
    date_of_birth: current.dateOfBirth,
    address: current.address,
    details: current.details,
    documents: current.documents,
  });
  if (missing.length) {
    return { message: `Your payout details are saved. Before sending, add: ${missing.join(", ")}.`, errors: {}, values };
  }

  const sent = await supabase.from("role_applications").update({ status: "submitted" }).eq("id", current.id);
  if (sent.error) return failed("submitApplication send", sent.error, values);
  redirect(`/apply/${APPLY_COPY[role].slug}/sent`);
}

export type AttachResult = { ok: true; documents: StoredDocument[] } | { ok: false; message: string };

/**
 * Record a file the applicant uploaded straight to private storage. The browser sends only the
 * path; this checks the path is in the applicant's own application folder and that the file is
 * really there (read as the applicant), before adding it to the application.
 */
export async function attachDocument(
  roleValue: string,
  input: { kind: string; path: string; name: string; size: number; type: string; expiresAt: string | null },
): Promise<AttachResult> {
  const role = roleOf(roleValue);
  const session = await signedIn();
  if (!session) return { ok: false, message: "Please sign in again." };
  const current = await getApplication(session.userId, role);
  if (!current || !isEditable(current.status)) return { ok: false, message: "This application can't be changed now." };

  const def = documentDef(role, input?.kind);
  if (!def) return { ok: false, message: "Unknown document." };
  if (!isOwnDocumentPath(input.path, session.userId, current.id, def.kind)) return { ok: false, message: "That upload didn't work. Please try again." };
  const allowed = def.photosOnly ? PHOTO_TYPES : DOCUMENT_TYPES;
  if (!allowed.includes(input.type) || !(input.size > 0 && input.size <= MAX_FILE_BYTES)) {
    return { ok: false, message: def.photosOnly ? "Add a JPG, PNG or WebP photo up to 10 MB." : "Add a photo or PDF up to 10 MB." };
  }
  let expiresAt: string | null = null;
  if (def.expires) {
    if (!input.expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt)) return { ok: false, message: "Enter the expiry date first." };
    if (new Date(`${input.expiresAt}T23:59:59+01:00`) < new Date()) return { ok: false, message: "That certificate has expired. Upload a current one." };
    expiresAt = input.expiresAt;
  }
  const same = current.documents.filter((d) => d.kind === def.kind);
  if (def.max > 1 && same.length >= def.max) return { ok: false, message: `You can add up to ${def.max}.` };

  const supabase = await createClient();
  const folder = documentFolder(session.userId, current.id);
  const file = input.path.slice(folder.length);
  const { data: found, error: listError } = await supabase.storage.from("private-documents").list(folder.slice(0, -1), { search: file, limit: 1 });
  if (listError || !found?.some((f) => f.name === file)) return { ok: false, message: "We couldn't find that upload. Please try again." };

  const doc: StoredDocument = {
    kind: def.kind,
    label: def.label,
    path: input.path,
    name: String(input.name ?? "file").replace(/[\u0000-\u001f<>]/g, "").slice(0, 80) || "file",
    size: Math.round(input.size),
    uploaded_at: new Date().toISOString(),
    expires_at: expiresAt,
  };
  // A single-file document is replaced; photos are added.
  const documents = [...current.documents.filter((d) => def.max > 1 || d.kind !== def.kind), doc];
  const { error } = await supabase.from("role_applications").update({ documents: documents as unknown as JsonValue }).eq("id", current.id);
  if (error) {
    console.error("attachDocument", error.code);
    return { ok: false, message: "Couldn't save the document. Please try again." };
  }
  refresh();
  return { ok: true, documents };
}

/** Take a file off the application. (The stored copy stays private to the applicant and reviewers.) */
export async function removeDocument(roleValue: string, path: string): Promise<AttachResult> {
  const role = roleOf(roleValue);
  const session = await signedIn();
  if (!session) return { ok: false, message: "Please sign in again." };
  const current = await getApplication(session.userId, role);
  if (!current || !isEditable(current.status)) return { ok: false, message: "This application can't be changed now." };
  const documents = current.documents.filter((d) => d.path !== path);
  const supabase = await createClient();
  const { error } = await supabase.from("role_applications").update({ documents: documents as unknown as JsonValue }).eq("id", current.id);
  if (error) return { ok: false, message: "Couldn't remove it. Please try again." };
  refresh();
  return { ok: true, documents };
}

async function rawDetails(id: string): Promise<Record<string, Json>> {
  const supabase = await createClient();
  const { data } = await supabase.from("role_applications").select("details").eq("id", id).single();
  const d = data?.details;
  return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, Json>) : {};
}

function failed(where: string, error: { code?: string; message: string }, values: Record<string, string>): StepFormState {
  console.error(where, error.code);
  if (error.code === "23505") return { message: "You already have an application for this role.", errors: {}, values };
  return { message: "Couldn't save. Please try again.", errors: {}, values };
}
