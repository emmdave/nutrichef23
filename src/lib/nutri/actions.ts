"use server";

import { refresh } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getHealthProfile } from "@/lib/onboarding/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { NutriAiError, answerQuestion, planMeals, scanPhoto, type HistoryTurn } from "./ai";
import {
  HISTORY_TURNS,
  MAX_NOTE,
  MAX_QUESTION,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  buildPlanDays,
  cleanAnswer,
  cleanEditedItems,
  cleanScan,
  dailyTarget,
  hasConditionGoal,
  isKnownNutriError,
  nutriErrorMessage,
  readPlanDays,
  scanTotals,
  type PlanRequest,
  type PlanTweak,
} from "./core";
import { listPlanCandidates } from "./server";

// Nutri actions. Each AI call costs one of the person's daily turns (nutri_take_turn); a turn is
// given back when the AI call fails. Chat messages are written with the server key only, so
// nobody can put words in Nutri's mouth from the browser.

type Fail = { ok: false; message: string };
const fail = (code: string): Fail => ({ ok: false, message: nutriErrorMessage(code) });

async function takeTurn(): Promise<Fail | null> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("nutri_take_turn");
  if (!error) return null;
  if (!isKnownNutriError(error.message)) console.error("nutri_take_turn", error.code);
  return fail(error.message);
}

async function giveBack(userId: string) {
  const { error } = await createAdminClient().rpc("nutri_give_back", { p_user: userId });
  if (error) console.error("nutri_give_back", error.code);
}

async function saveMessages(
  userId: string,
  rows: { role: "user" | "assistant"; content: string; kind?: "text" | "scan" | "plan"; referred?: boolean; data?: Record<string, Json> }[],
) {
  const base = Date.now();
  const { error } = await createAdminClient()
    .from("assistant_messages")
    .insert(
      rows.map((r, i) => ({
        user_id: userId,
        role: r.role,
        content: r.content,
        kind: r.kind ?? "text",
        referred_to_dietitian: r.referred ?? false,
        data: r.data ?? {},
        // Keep the question before the answer even when both land in the same millisecond.
        created_at: new Date(base + i).toISOString(),
      })),
    );
  if (error) console.error("nutri save messages", error.code);
}

async function aiFailed(userId: string, error: unknown): Promise<Fail> {
  await giveBack(userId);
  return fail(error instanceof NutriAiError ? error.code : "ai_failed");
}

async function context(userId: string) {
  const health = await getHealthProfile(userId);
  return { health, target: dailyTarget(health) };
}

// Ask a question ---------------------------------------------------------------------------------

export type AskResult = { ok: true } | Fail;

export async function askNutri(question: string): Promise<AskResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  const text = typeof question === "string" ? question.trim() : "";
  if (!text) return fail("question_empty");
  if (text.length > MAX_QUESTION) return fail("question_too_long");

  const refused = await takeTurn();
  if (refused) return refused;

  const supabase = await createClient();
  const [{ health, target }, past] = await Promise.all([
    context(session.userId),
    supabase.from("assistant_messages").select("role, content").eq("user_id", session.userId).order("created_at", { ascending: false }).limit(HISTORY_TURNS),
  ]);
  const history: HistoryTurn[] = (past.data ?? []).reverse().map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));

  let answer;
  try {
    answer = cleanAnswer(await answerQuestion({ question: text, history, health, target }), text);
  } catch (error) {
    return aiFailed(session.userId, error);
  }

  const reply = answer.tips.length ? `${answer.reply}\n${answer.tips.map((t) => `- ${t}`).join("\n")}` : answer.reply;
  await saveMessages(session.userId, [
    { role: "user", content: text, referred: answer.referToDietitian },
    { role: "assistant", content: reply, referred: answer.referToDietitian, data: { tips: answer.tips, reply: answer.reply, urgent: answer.urgent } },
  ]);
  refresh();
  return { ok: true };
}

// Photo scan ---------------------------------------------------------------------------------------

export type ScanActionResult = { ok: true; scanId: string } | { ok: true; scanId: null; message: string } | Fail;

export async function scanFood(form: FormData): Promise<ScanActionResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return fail("photo_missing");
  if (!(PHOTO_TYPES as readonly string[]).includes(photo.type)) return fail("photo_type");
  if (photo.size > PHOTO_MAX_BYTES) return fail("photo_too_big");
  const noteRaw = form.get("note");
  const note = typeof noteRaw === "string" ? noteRaw.trim().slice(0, MAX_NOTE) : "";

  const refused = await takeTurn();
  if (refused) return refused;

  const { health, target } = await context(session.userId);
  let scan;
  try {
    const image = Buffer.from(await photo.arrayBuffer());
    scan = cleanScan(await scanPhoto({ image, mediaType: photo.type as (typeof PHOTO_TYPES)[number], note, health, target }));
  } catch (error) {
    return aiFailed(session.userId, error);
  }

  if (!scan.isFood) {
    return { ok: true, scanId: null, message: "I couldn't see any food or drink in that photo. Try another one, close up and in good light." };
  }

  const totals = scanTotals(scan.items);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_scans")
    .insert({
      status: scan.confidence === "low" ? "low_confidence" : "ready",
      confidence: scan.confidence,
      items: scan.items as unknown as NonNullable<Json>,
      total_calories: totals.calories,
      total_protein: totals.protein,
      total_carbs: totals.carbs,
      total_fat: totals.fat,
      description: scan.description || null,
      tip: scan.tip || null,
      note: note || null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("nutri save scan", error.code);
    return fail("save_failed");
  }

  const itemLine = scan.items.map((i) => `${i.name} (${i.portion}) about ${i.calories} kcal`).join("; ");
  await saveMessages(session.userId, [
    { role: "user", content: `[Food photo] ${note || "How many calories is this?"}`, kind: "scan", data: { link_id: data.id } },
    { role: "assistant", content: `${scan.description} Estimate about ${totals.calories} kcal: ${itemLine}.${scan.tip ? ` ${scan.tip}` : ""}`, kind: "scan", data: { link_id: data.id } },
  ]);
  refresh();
  return { ok: true, scanId: data.id };
}

export type SimpleResult = { ok: true } | Fail;

/** "Log this meal" (or take it back off today's log). */
export async function logScan(scanId: string, logged: boolean): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  if (!isUuid(scanId)) return fail("scan_missing");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_scans")
    .update({ logged_at: logged ? new Date().toISOString() : null })
    .eq("id", scanId)
    .eq("user_id", session.userId)
    .select("id");
  if (error) {
    console.error("nutri log scan", error.code);
    return fail("save_failed");
  }
  if (!data.length) return fail("scan_missing");
  refresh();
  return { ok: true };
}

/** "Fix the items": the customer's own names and numbers replace the estimate, and the meal is logged. */
export async function fixScanItems(scanId: string, items: unknown): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  if (!isUuid(scanId)) return fail("scan_missing");
  const clean = cleanEditedItems(items);
  if (!clean.length) return { ok: false, message: "Keep at least one item with a name." };
  const totals = scanTotals(clean);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_scans")
    .update({
      status: "manual",
      items: clean as unknown as NonNullable<Json>,
      total_calories: totals.calories,
      total_protein: totals.protein,
      total_carbs: totals.carbs,
      total_fat: totals.fat,
      logged_at: new Date().toISOString(),
    })
    .eq("id", scanId)
    .eq("user_id", session.userId)
    .select("id");
  if (error) {
    console.error("nutri fix scan", error.code);
    return fail("save_failed");
  }
  if (!data.length) return fail("scan_missing");
  refresh();
  return { ok: true };
}

// Meal plan ------------------------------------------------------------------------------------------

export async function makePlan(input: { request: PlanRequest; tweak?: PlanTweak; wish?: string }): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  const request: PlanRequest = input.request === "week" ? "week" : "today";
  const tweak: PlanTweak = input.tweak === "cheaper" || input.tweak === "more_protein" ? input.tweak : null;
  const wish = typeof input.wish === "string" ? input.wish.trim().slice(0, MAX_NOTE) : "";

  const refused = await takeTurn();
  if (refused) return refused;

  const { health, target } = await context(session.userId);
  let days;
  let intro = "";
  try {
    const candidates = await listPlanCandidates(health?.avoidedFoods ?? []);
    const raw = await planMeals({ request, tweak, wish, health, target, candidates });
    days = buildPlanDays(raw, candidates);
    intro = typeof (raw as { intro?: unknown })?.intro === "string" ? ((raw as { intro: string }).intro).slice(0, 300) : "";
  } catch (error) {
    return aiFailed(session.userId, error);
  }
  if (!days.length) return aiFailed(session.userId, new NutriAiError("ai_failed"));

  const supabase = await createClient();
  await supabase.from("meal_plans").update({ active: false }).eq("user_id", session.userId).eq("source", "ai").eq("active", true);
  const title = request === "week" ? "This week's plan" : "Today's plan";
  const { data, error } = await supabase
    .from("meal_plans")
    .insert({
      user_id: session.userId,
      source: "ai",
      status: "shared",
      title,
      goals: health?.goals ?? [],
      dislikes: health?.avoidedFoods ?? [],
      preferences: [tweak === "cheaper" ? "Cheaper options" : tweak === "more_protein" ? "More protein" : null, wish || null].filter(Boolean).join(". ") || null,
      notes: intro || null,
      days: days as unknown as NonNullable<Json>,
      start_date: new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date()),
    })
    .select("id")
    .single();
  if (error) {
    console.error("nutri save plan", error.code);
    return fail("save_failed");
  }

  const ask = request === "week" ? "Plan the whole week" : tweak === "cheaper" ? "Cheaper options" : tweak === "more_protein" ? "More protein" : "Plan my meals for today";
  const summary = days
    .map((d) => `${d.label}: ${d.meals.map((m) => `${m.slot} ${m.options[0].name}`).join(", ")}`)
    .join(". ");
  await saveMessages(session.userId, [
    { role: "user", content: wish ? `${ask}. ${wish}` : ask, kind: "plan", data: { link_id: data.id } },
    { role: "assistant", content: `${intro} ${summary}`.trim(), kind: "plan", referred: hasConditionGoal(health), data: { link_id: data.id } },
  ]);
  refresh();
  return { ok: true };
}

/** "Swap": show the next option for one meal. No AI call. */
export async function swapMeal(planId: string, dayIndex: number, mealIndex: number): Promise<SimpleResult> {
  const session = await getSession();
  if (!session) return fail("not_signed_in");
  if (!isUuid(planId) || !Number.isInteger(dayIndex) || !Number.isInteger(mealIndex)) return fail("plan_missing");
  const supabase = await createClient();
  const { data, error } = await supabase.from("meal_plans").select("days").eq("id", planId).eq("user_id", session.userId).eq("source", "ai").maybeSingle();
  if (error) {
    console.error("nutri swap read", error.code);
    return fail("save_failed");
  }
  if (!data) return fail("plan_missing");
  const days = readPlanDays(data.days);
  const meal = days[dayIndex]?.meals[mealIndex];
  if (!meal || meal.options.length < 2) return fail("plan_missing");
  meal.chosen = (meal.chosen + 1) % meal.options.length;
  const { error: upd } = await supabase.from("meal_plans").update({ days: days as unknown as NonNullable<Json> }).eq("id", planId).eq("user_id", session.userId);
  if (upd) {
    console.error("nutri swap save", upd.code);
    return fail("save_failed");
  }
  refresh();
  return { ok: true };
}
