"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { MAX_MESSAGE, dietitianErrorMessage, isKnownDietitianError } from "@/lib/dietitian/core";

// Chat for both sides (patient and dietitian; chef chats later). The database function checks the
// sender is part of the chat and keeps back messages with phone numbers or emails.

export type SendResult = { ok: true; blocked: boolean } | { ok: false; message: string };

export async function sendChatMessage(threadId: string, body: string): Promise<SendResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: dietitianErrorMessage("not_signed_in") };
  if (!isUuid(threadId)) return { ok: false, message: dietitianErrorMessage("thread_missing") };
  const text = typeof body === "string" ? body.trim() : "";
  if (!text) return { ok: false, message: dietitianErrorMessage("message_empty") };
  if (text.length > MAX_MESSAGE) return { ok: false, message: dietitianErrorMessage("message_too_long") };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_chat_message", { p_thread_id: threadId, p_body: text });
  if (error) {
    if (!isKnownDietitianError(error.message)) console.error("send_chat_message", error.code);
    return { ok: false, message: dietitianErrorMessage(error.message) };
  }
  refresh();
  return { ok: true, blocked: data?.[0]?.status === "blocked" };
}

/** The patient shows (or stops showing) their health goals to one dietitian they booked. */
export async function setHealthSharing(dietitianUserId: string, share: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Please sign in again." };
  if (!isUuid(dietitianUserId)) return { ok: false, message: "We couldn't find that dietitian." };
  const supabase = await createClient();
  const { error } = share
    ? await supabase.from("health_shares").upsert({ dietitian_user_id: dietitianUserId }, { onConflict: "patient_id,dietitian_user_id", ignoreDuplicates: true })
    : await supabase.from("health_shares").delete().eq("patient_id", session.userId).eq("dietitian_user_id", dietitianUserId);
  if (error) {
    console.error("setHealthSharing", error.code);
    return { ok: false, message: "Couldn't change that. Please try again." };
  }
  refresh();
  return { ok: true };
}
