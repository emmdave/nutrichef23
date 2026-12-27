import "server-only";
import { createClient } from "@/lib/supabase/server";
import { readThread, type ChatMessage } from "@/lib/dietitian/server";
import { readPlanMeals, type PlanMeal } from "@/lib/dietitian/core";

// The customer's side of chats and of the meal plans dietitians send them. Reads as the customer.

export type ChatSummary = {
  id: string;
  partnerName: string;
  partnerType: "chef" | "fruit_and_blend" | "dietitian";
  partnerUserId: string;
  lastAt: string | null;
  preview: string | null;
  active: boolean;
};

export async function listMyChats(userId: string): Promise<ChatSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chat_threads")
    .select("id, partner_name, partner_type, partner_user_id, last_message_at, last_message_text, status, created_at")
    .eq("customer_id", userId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(50);
  if (error) throw new Error(`Could not load your chats: ${error.message}`);
  const threads = data ?? [];
  // Consultation chats keep no preview on the thread (support can list threads): read the latest message.
  const previews = new Map<string, string>();
  const ids = threads.filter((t) => t.partner_type === "dietitian").map((t) => t.id);
  if (ids.length) {
    const { data: recent } = await supabase
      .from("chat_messages")
      .select("thread_id, body, created_at")
      .in("thread_id", ids)
      .order("created_at", { ascending: false })
      .limit(200);
    for (const m of recent ?? []) if (!previews.has(m.thread_id)) previews.set(m.thread_id, m.body);
  }
  return threads.map((t) => ({
    id: t.id,
    partnerName: t.partner_name?.trim() || "NutriChef partner",
    partnerType: t.partner_type as ChatSummary["partnerType"],
    partnerUserId: t.partner_user_id,
    lastAt: t.last_message_at ?? t.created_at,
    preview: previews.get(t.id) ?? t.last_message_text,
    active: t.status === "active",
  }));
}

export type MyChat = ChatSummary & { messages: ChatMessage[]; nextSession: { id: string; scheduledAt: string; durationMins: number } | null };

export async function getMyChat(userId: string, threadId: string): Promise<MyChat | null> {
  const supabase = await createClient();
  const { data: t, error } = await supabase
    .from("chat_threads")
    .select("id, partner_name, partner_type, partner_user_id, last_message_at, status, created_at")
    .eq("id", threadId)
    .eq("customer_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the chat: ${error.message}`);
  if (!t) return null;
  const [messages, next] = await Promise.all([
    readThread(t.id, userId),
    t.partner_type === "dietitian"
      ? supabase
          .from("appointments")
          .select("id, scheduled_at, duration_minutes")
          .eq("patient_id", userId)
          .eq("dietitian_user_id", t.partner_user_id)
          .in("status", ["booked", "confirmed", "in_progress"])
          .gte("scheduled_at", new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
          .order("scheduled_at")
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return {
    id: t.id,
    partnerName: t.partner_name?.trim() || "NutriChef partner",
    partnerType: t.partner_type as ChatSummary["partnerType"],
    partnerUserId: t.partner_user_id,
    lastAt: t.last_message_at ?? t.created_at,
    preview: null,
    active: t.status === "active",
    messages,
    nextSession: next.data ? { id: next.data.id, scheduledAt: next.data.scheduled_at, durationMins: next.data.duration_minutes } : null,
  };
}

/** The chat with the dietitian of one appointment, if it exists. */
export async function chatWithDietitian(userId: string, dietitianUserId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("chat_threads")
    .select("id")
    .eq("customer_id", userId)
    .eq("partner_user_id", dietitianUserId)
    .eq("partner_type", "dietitian")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export async function isSharingHealth(userId: string, dietitianUserId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("health_shares").select("dietitian_user_id").eq("patient_id", userId).eq("dietitian_user_id", dietitianUserId).maybeSingle();
  return Boolean(data);
}

export type MyMealPlan = {
  id: string;
  title: string;
  dietitianName: string | null;
  calories: number | null;
  instructions: string | null;
  meals: PlanMeal[];
  active: boolean;
  updatedAt: string;
};

export async function getMyMealPlan(userId: string, planId: string): Promise<MyMealPlan | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_plans")
    .select("id, title, dietitian_name, calories_per_day, dietary_instructions, days, active, updated_at")
    .eq("id", planId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the plan: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    title: data.title,
    dietitianName: data.dietitian_name,
    calories: data.calories_per_day,
    instructions: data.dietary_instructions,
    meals: readPlanMeals(data.days),
    active: data.active,
    updatedAt: data.updated_at,
  };
}
