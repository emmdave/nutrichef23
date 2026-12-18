"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { supabaseUrl } from "@/lib/supabase/env";
import { DOCUMENT_TYPES, MAX_FILE_BYTES, PHOTO_TYPES, documentDef } from "@/lib/applications/core";
import {
  actionMessage,
  isKnownActionError,
  isOwnDishPhoto,
  isOwnVerificationPath,
  validateDish,
  validateHours,
  type DishErrors,
} from "./core";
import { getKitchen } from "./server";

// Every action checks on the server that the caller holds the chef role, then acts as them, so
// row-level security and the database functions decide what they may touch.

export type ActionResult = { ok: true } | { ok: false; message: string };

async function chef() {
  const access = await checkAccess("chef");
  return access.ok ? access.session : null;
}

/** Accept or decline a new order. */
export async function respondToOrder(orderId: string, accept: boolean, reason?: string): Promise<ActionResult> {
  if (!(await chef())) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(orderId)) return { ok: false, message: actionMessage("order_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("chef_respond_to_order", {
    p_order_id: orderId,
    p_accept: accept,
    p_reason: typeof reason === "string" ? reason.slice(0, 200) : undefined,
  });
  if (error) {
    if (!isKnownActionError(error.message)) console.error("chef_respond_to_order failed", error.code);
    refresh();
    return { ok: false, message: actionMessage(error.message) };
  }
  refresh();
  return { ok: true };
}

/** Tell the rider (and customer) the food is ready. */
export async function markReady(orderId: string): Promise<ActionResult> {
  if (!(await chef())) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(orderId)) return { ok: false, message: actionMessage("order_missing") };
  const supabase = await createClient();
  const { error } = await supabase.rpc("chef_mark_ready", { p_order_id: orderId });
  if (error) {
    if (!isKnownActionError(error.message)) console.error("chef_mark_ready failed", error.code);
    refresh();
    return { ok: false, message: actionMessage(error.message) };
  }
  refresh();
  return { ok: true };
}

/** "You're open for orders" switch. */
export async function setOpen(open: boolean): Promise<ActionResult> {
  const session = await chef();
  if (!session) return { ok: false, message: actionMessage("not_signed_in") };
  const supabase = await createClient();
  const { error } = await supabase.from("chef_profiles").update({ is_online: Boolean(open) }).eq("user_id", session.userId);
  if (error) {
    console.error("setOpen", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}

/** Menu availability switch ("Sold out today" when off). */
export async function setDishAvailable(dishId: string, available: boolean): Promise<ActionResult> {
  const session = await chef();
  if (!session) return { ok: false, message: actionMessage("not_signed_in") };
  if (!isUuid(dishId)) return { ok: false, message: "That dish isn't on your menu." };
  const kitchen = await getKitchen(session.userId);
  if (!kitchen) return { ok: false, message: "Your kitchen isn't set up yet." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("menu_items")
    .update({ is_available: Boolean(available) })
    .eq("id", dishId)
    .eq("chef_profile_id", kitchen.id)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("setDishAvailable", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}

export type DishFormState = { message: string | null; errors: DishErrors; values: Record<string, string> };

/** Add a dish (no id) or save changes to one. */
export async function saveDish(dishId: string | null, _prev: DishFormState, form: FormData): Promise<DishFormState> {
  const values: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) values[k] = v.slice(0, 600);
  const session = await chef();
  if (!session) return { message: "Please sign in again.", errors: {}, values };
  const kitchen = await getKitchen(session.userId);
  if (!kitchen) return { message: "Your kitchen isn't set up yet.", errors: {}, values };

  const { value, errors } = validateDish(values);
  if (!value) return { message: null, errors, values };

  const photo = (values.image_url ?? "").trim();
  if (photo && !(supabaseUrl && isOwnDishPhoto(photo, supabaseUrl, session.userId))) {
    return { message: "That photo didn't upload properly. Please add it again.", errors: {}, values };
  }

  const supabase = await createClient();
  const row = { ...value, image_url: photo || null };
  if (dishId) {
    if (!isUuid(dishId)) return { message: "That dish isn't on your menu.", errors: {}, values };
    const { data, error } = await supabase.from("menu_items").update(row).eq("id", dishId).eq("chef_profile_id", kitchen.id).select("id");
    if (error || !data?.length) {
      if (error) console.error("saveDish update", error.code);
      return { message: "Couldn't save the dish. Please try again.", errors: {}, values };
    }
  } else {
    const { error } = await supabase.from("menu_items").insert({ ...row, chef_profile_id: kitchen.id });
    if (error) {
      console.error("saveDish insert", error.code);
      return { message: "Couldn't add the dish. Please try again.", errors: {}, values };
    }
  }
  redirect("/chef/menu");
}

export async function deleteDish(dishId: string): Promise<void> {
  const session = await chef();
  if (!session || !isUuid(dishId)) redirect("/chef/menu");
  const kitchen = await getKitchen(session.userId);
  if (kitchen) {
    const supabase = await createClient();
    const { error } = await supabase.from("menu_items").delete().eq("id", dishId).eq("chef_profile_id", kitchen.id);
    if (error) console.error("deleteDish", error.code);
  }
  redirect("/chef/menu");
}

export type HoursFormState = { message: string | null; saved: boolean };

export async function saveHours(_prev: HoursFormState, form: FormData): Promise<HoursFormState> {
  const session = await chef();
  if (!session) return { message: "Please sign in again.", saved: false };
  const days = form.getAll("days").filter((d): d is string => typeof d === "string");
  const { value, error } = validateHours({ days, opensAt: String(form.get("opens_at") ?? ""), closesAt: String(form.get("closes_at") ?? "") });
  if (!value) return { message: error, saved: false };
  const supabase = await createClient();
  const { error: dbError } = await supabase.from("chef_profiles").update(value).eq("user_id", session.userId);
  if (dbError) {
    console.error("saveHours", dbError.code);
    return { message: "Couldn't save your hours. Please try again.", saved: false };
  }
  redirect("/chef/account");
}

/**
 * Record a renewed or replacement verification document the chef uploaded straight to private
 * storage. The browser sends only the path: this checks it is in the chef's own verification
 * folder and that the file is there, then adds it for the verification team to review. A chef can
 * never mark their own document approved (the database refuses it too).
 */
export async function addVerificationDocument(input: {
  kind: string;
  path: string;
  name: string;
  size: number;
  type: string;
  expiresAt: string | null;
  /** Whose documents: a chef's (default), a Fruit & Blend vendor's or a dietitian's. */
  role?: "chef" | "fruit_and_blend" | "dietitian";
}): Promise<ActionResult> {
  const role = input?.role === "fruit_and_blend" || input?.role === "dietitian" ? input.role : "chef";
  const access = await checkAccess(role);
  const session = access.ok ? access.session : null;
  if (!session) return { ok: false, message: "Please sign in again." };
  const def = documentDef(role, input?.kind);
  if (!def) return { ok: false, message: "Unknown document." };
  if (!isOwnVerificationPath(input.path, session.userId, def.kind)) return { ok: false, message: "That upload didn't work. Please try again." };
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

  const supabase = await createClient();
  const folder = `${session.userId}/verification`;
  const file = input.path.slice(folder.length + 1);
  const { data: found, error: listError } = await supabase.storage.from("private-documents").list(folder, { search: file, limit: 1 });
  if (listError || !found?.some((f) => f.name === file)) return { ok: false, message: "We couldn't find that upload. Please try again." };

  const { error } = await supabase.from("verification_documents").insert({
    role,
    kind: def.kind,
    label: def.label,
    path: input.path,
    file_name: String(input.name ?? "file").replace(/[\u0000-\u001f<>]/g, "").slice(0, 80) || "file",
    expires_at: expiresAt,
  });
  if (error) {
    console.error("addVerificationDocument", error.code);
    return { ok: false, message: "Couldn't save the document. Please try again." };
  }
  refresh();
  return { ok: true };
}
