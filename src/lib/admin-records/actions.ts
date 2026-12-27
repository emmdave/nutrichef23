"use server";

import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { isKnownSuspendError, suspendErrorMessage } from "./core";

export type SuspendFormState = { message: string | null; ok: boolean };

/** Suspend (with a reason) or restore a customer. Operations only; the database checks again. */
export async function setCustomerSuspended(_prev: SuspendFormState, form: FormData): Promise<SuspendFormState> {
  const access = await checkAccess("admin", "customers");
  if (!access.ok) return { message: suspendErrorMessage("not_allowed"), ok: false };
  const id = form.get("customerId");
  const suspend = form.get("suspend") === "true";
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300);
  if (!isUuid(id)) return { message: suspendErrorMessage("customer_missing"), ok: false };
  if (suspend && !reason) return { message: suspendErrorMessage("reason_needed"), ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_customer_suspended", { p_id: id, p_suspend: suspend, p_reason: reason || undefined });
  if (error) {
    if (!isKnownSuspendError(error.message)) console.error("admin_set_customer_suspended", error.code);
    return { message: suspendErrorMessage(error.message), ok: false };
  }
  refresh();
  return { message: suspend ? "Suspended. They can't place orders or book consultations until restored." : "Restored. They can order again.", ok: true };
}
