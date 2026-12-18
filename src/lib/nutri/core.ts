// Nutri (AI food assistant): pure rules shared by pages, actions and tests. No AI calls here.
import type { HealthProfile } from "@/lib/onboarding/server";
import { needsDietitian } from "@/lib/onboarding/core";

export const MAX_QUESTION = 1000;
export const MAX_NOTE = 200;
/** Photo size the browser shrinks to before sending (longest side, px) and the most we accept. */
export const PHOTO_MAX_SIDE = 1280;
export const PHOTO_MAX_BYTES = 900_000;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Messages of earlier chat Nutri sees with each question. */
export const HISTORY_TURNS = 12;

export const DISCLAIMER = "Nutri gives general guidance, not medical advice. For health conditions, talk to a dietitian.";
export const CONDITION_NOTE = "Because this is a health condition, a licensed dietitian should set your plan. Nutri can't replace your doctor.";
export const URGENT_NOTE = "If you feel unwell right now, call 112 or go to the nearest hospital. Don't wait for an app.";

// Safety ------------------------------------------------------------------------------------------
// Nutri's instructions already tell it to flag health conditions. These patterns are a second check
// on the customer's own words, so a referral is shown even if the AI forgets.

const CONDITION_PATTERNS: RegExp[] = [
  /diabet/i, /blood\s*sugar/i, /\binsulin\b/i, /\bglucose\b/i, /\ba1c\b/i, /prediabet/i,
  /hypertensi/i, /(high|low)\s*(blood\s*)?pressure/i, /\bbp\b/i, /cholesterol/i,
  /heart\s*(disease|attack|failure|condition|problem)/i, /\bstroke\b/i,
  /kidney/i, /\brenal\b/i, /dialysis/i, /\bliver\b/i, /hepatitis/i, /\bgout\b/i,
  /pregnan/i, /breast\s*-?feed/i, /lactat/i,
  /\bulcer\b/i, /crohn/i, /colitis/i, /\bibs\b/i, /celiac|coeliac/i, /gastritis/i,
  /cancer/i, /chemo/i, /\bpcos\b/i, /thyroid/i, /an(a)?emi/i, /sickle\s*cell/i, /\bhiv\b/i,
  /allerg/i, /intoleran/i,
  /eating\s*disorder/i, /anorexi/i, /bulimi/i, /binge/i, /purg(e|ing)/i, /starv(e|ing)\s*myself/i,
  /medicat/i, /prescri/i, /metformin/i, /\bdrugs?\b/i, /surgery/i, /my\s*doctor/i,
];

const URGENT_PATTERNS: RegExp[] = [
  /chest\s*pain/i, /can'?t\s*breathe/i, /trouble\s*breathing/i, /faint(ed|ing)?/i, /passed\s*out/i,
  /suicid/i, /kill\s*myself/i, /self[-\s]*harm/i, /hurt\s*myself/i, /overdose/i,
  /throat\s*(is\s*)?(closing|swelling)/i, /anaphyla/i, /vomiting\s*blood/i,
];

/** True when the customer's words touch a health condition, pregnancy, medicine or disordered eating. */
export function mentionsHealthCondition(text: string): boolean {
  return CONDITION_PATTERNS.some((p) => p.test(text));
}

/** True when the words suggest something urgent (emergency, self-harm). */
export function mentionsUrgent(text: string): boolean {
  return URGENT_PATTERNS.some((p) => p.test(text));
}

/** The customer's goals already include a condition goal (blood sugar, heart health). */
export function hasConditionGoal(health: Pick<HealthProfile, "goals"> | null): boolean {
  return health ? needsDietitian(health.goals) : false;
}

// Daily calorie target ------------------------------------------------------------------------------

const ACTIVITY_FACTOR: Record<string, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };

/**
 * Rough daily calories (Mifflin-St Jeor, then activity and goal), rounded to 50. Null when the
 * profile lacks age, sex, height or weight, or the person has a condition goal (a dietitian sets
 * those targets) or said "prefer not to say"/"other" (the formula needs one of the two).
 */
export function dailyTarget(health: HealthProfile | null): number | null {
  if (!health || hasConditionGoal(health)) return null;
  const { age, sex, heightCm, weightKg } = health;
  if (!age || !heightCm || !weightKg || (sex !== "female" && sex !== "male")) return null;
  if (age < 18) return null;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
  let kcal = bmr * (ACTIVITY_FACTOR[health.activityLevel ?? "light"] ?? 1.375);
  if (health.goals.includes("lose_weight")) kcal -= 500;
  else if (health.goals.includes("gain_weight") || health.goals.includes("build_muscle")) kcal += 300;
  const floor = sex === "male" ? 1500 : 1200;
  return Math.round(Math.max(kcal, floor) / 50) * 50;
}

/** Whole percent of the daily target, capped at 999. */
export function percentOfTarget(kcal: number, target: number | null): number | null {
  if (!target || target <= 0) return null;
  return Math.min(999, Math.round((kcal / target) * 100));
}

// Foods to avoid ------------------------------------------------------------------------------------

const AVOID_WORDS: Record<string, string[]> = {
  pork: ["pork", "bacon", "ham", "suya pork", "sausage"],
  beef: ["beef", "cow", "shaki", "ponmo", "kpomo", "suya", "oxtail"],
  seafood: ["fish", "prawn", "shrimp", "crab", "crayfish", "lobster", "periwinkle", "mackerel", "titus", "tilapia", "catfish", "stockfish", "panla", "seafood", "oyster", "calamari", "squid"],
  nuts: ["nut", "groundnut", "peanut", "cashew", "almond", "tiger nut", "kuli"],
  dairy: ["milk", "cheese", "yoghurt", "yogurt", "cream", "butter", "wara"],
  eggs: ["egg"],
  gluten: ["bread", "wheat", "pasta", "spaghetti", "noodle", "semovita", "flour"],
};

/** True when a dish's words name something the customer avoids (best effort; the AI checks too). */
export function clashesWithAvoided(dishText: string, avoided: readonly string[]): boolean {
  const text = dishText.toLowerCase();
  return avoided.some((a) => {
    const key = a.trim().toLowerCase();
    const words = AVOID_WORDS[key] ?? (key.includes("only") ? [] : [key]);
    return words.some((w) => w && text.includes(w));
  });
}

// What the AI sends back, checked ------------------------------------------------------------------

export type NutriAnswer = {
  reply: string;
  tips: string[];
  /** A licensed dietitian should take this on (condition, pregnancy, medicine, disordered eating). */
  referToDietitian: boolean;
  urgent: boolean;
};

export type ScanItem = { name: string; portion: string; calories: number; protein: number; carbs: number; fat: number };

export type ScanResult = {
  isFood: boolean;
  description: string;
  items: ScanItem[];
  confidence: "low" | "medium" | "high";
  tip: string;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), max) : 0;
};

export function cleanAnswer(raw: unknown, question: string): NutriAnswer {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const tips = Array.isArray(o.tips) ? o.tips.map((t) => str(t, 200)).filter(Boolean).slice(0, 6) : [];
  return {
    reply: str(o.reply, 2000) || "Sorry, I couldn't answer that. Please try asking another way.",
    tips,
    referToDietitian: o.refer_to_dietitian === true || mentionsHealthCondition(question),
    urgent: o.urgent === true || mentionsUrgent(question),
  };
}

export function cleanScan(raw: unknown): ScanResult {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const items: ScanItem[] = (Array.isArray(o.items) ? o.items : [])
    .map((i) => {
      const it = (i && typeof i === "object" ? i : {}) as Record<string, unknown>;
      return {
        name: str(it.name, 60),
        portion: str(it.portion, 60),
        calories: num(it.calories, 5000),
        protein: num(it.protein_g, 500),
        carbs: num(it.carbs_g, 1000),
        fat: num(it.fat_g, 500),
      };
    })
    .filter((i) => i.name)
    .slice(0, 12);
  const confidence = o.confidence === "high" || o.confidence === "medium" ? o.confidence : "low";
  const isFood = o.is_food !== false && items.length > 0;
  return { isFood, description: str(o.description, 300), items: isFood ? items : [], confidence, tip: str(o.tip, 300) };
}

export function scanTotals(items: readonly ScanItem[]) {
  return items.reduce(
    (t, i) => ({ calories: t.calories + i.calories, protein: t.protein + i.protein, carbs: t.carbs + i.carbs, fat: t.fat + i.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** Items the customer corrected on "Fix the items". Bad rows are dropped. */
export function cleanEditedItems(raw: unknown): ScanItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((i) => {
      const it = (i && typeof i === "object" ? i : {}) as Record<string, unknown>;
      return { name: str(it.name, 60), portion: str(it.portion, 60), calories: num(it.calories, 5000), protein: num(it.protein, 500), carbs: num(it.carbs, 1000), fat: num(it.fat, 500) };
    })
    .filter((i) => i.name)
    .slice(0, 12);
}

// Meal plans ------------------------------------------------------------------------------------------

export const MEAL_SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
export const SLOT_LABEL: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", snack: "Snack", dinner: "Dinner" };

/** A dish Nutri may put in a plan: available, from a verified kitchen. */
export type PlanCandidate = {
  id: string;
  name: string;
  kitchen: string;
  kitchenId: string;
  kitchenKind: "chef" | "fruit_and_blend";
  calories: number | null;
  protein: number | null;
  price: number;
  category: string | null;
  about: string;
};

export type PlanOption = {
  dishId: string | null;
  name: string;
  kitchen: string | null;
  kitchenId: string | null;
  kitchenKind: "chef" | "fruit_and_blend" | null;
  calories: number | null;
  price: number | null;
};

export type PlanMeal = { slot: MealSlot; time: string; note: string; options: PlanOption[]; chosen: number };
export type PlanDay = { label: string; meals: PlanMeal[] };
export type PlanRequest = "today" | "week";
export type PlanTweak = "cheaper" | "more_protein" | null;

/**
 * Turn the AI's plan into stored days: dish ids must be from the candidate list (others become
 * "home idea" meals with the AI's own name and calories), options are deduplicated, at most 3 per
 * meal, at most 7 days and 5 meals a day.
 */
export function buildPlanDays(raw: unknown, candidates: readonly PlanCandidate[]): PlanDay[] {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const days = Array.isArray(o.days) ? o.days.slice(0, 7) : [];
  return days
    .map((d, i) => {
      const day = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
      const meals = (Array.isArray(day.meals) ? day.meals.slice(0, 5) : [])
        .map((m) => {
          const meal = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          const slot = (MEAL_SLOTS as readonly string[]).includes(meal.slot as string) ? (meal.slot as MealSlot) : null;
          if (!slot) return null;
          const options: PlanOption[] = [];
          const seen = new Set<string>();
          for (const opt of Array.isArray(meal.options) ? meal.options : []) {
            const op = (opt && typeof opt === "object" ? opt : {}) as Record<string, unknown>;
            const c = typeof op.dish_id === "string" ? byId.get(op.dish_id) : undefined;
            if (c) {
              if (seen.has(c.id)) continue;
              seen.add(c.id);
              options.push({ dishId: c.id, name: c.name, kitchen: c.kitchen, kitchenId: c.kitchenId, kitchenKind: c.kitchenKind, calories: c.calories ?? (num(op.calories, 3000) || null), price: c.price });
            } else {
              const name = str(op.name, 80);
              if (!name || seen.has(name.toLowerCase())) continue;
              seen.add(name.toLowerCase());
              options.push({ dishId: null, name, kitchen: null, kitchenId: null, kitchenKind: null, calories: num(op.calories, 3000) || null, price: null });
            }
            if (options.length === 3) break;
          }
          if (!options.length) return null;
          return { slot, time: str(meal.time, 12), note: str(meal.note, 160), options, chosen: 0 };
        })
        .filter((m): m is PlanMeal => m !== null);
      return { label: str(day.label, 30) || (days.length === 1 ? "Today" : `Day ${i + 1}`), meals };
    })
    .filter((d) => d.meals.length > 0);
}

export function chosenOption(meal: PlanMeal): PlanOption {
  return meal.options[meal.chosen] ?? meal.options[0];
}

export function dayTotals(day: PlanDay): { calories: number; price: number; unknownCalories: boolean; orderable: number } {
  let calories = 0;
  let price = 0;
  let unknownCalories = false;
  let orderable = 0;
  for (const meal of day.meals) {
    const o = chosenOption(meal);
    if (o.calories == null) unknownCalories = true;
    else calories += o.calories;
    if (o.price != null) {
      price += o.price;
      orderable += 1;
    }
  }
  return { calories, price, unknownCalories, orderable };
}

/** Read stored plan days back (they're jsonb), keeping only well-formed meals. */
export function readPlanDays(raw: unknown): PlanDay[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((d) => {
      const day = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
      const meals = (Array.isArray(day.meals) ? day.meals : [])
        .map((m) => {
          const meal = (m && typeof m === "object" ? m : {}) as Partial<PlanMeal>;
          if (!meal.slot || !(MEAL_SLOTS as readonly string[]).includes(meal.slot) || !Array.isArray(meal.options) || !meal.options.length) return null;
          const chosen = typeof meal.chosen === "number" && meal.chosen >= 0 && meal.chosen < meal.options.length ? meal.chosen : 0;
          return { slot: meal.slot, time: meal.time ?? "", note: meal.note ?? "", options: meal.options as PlanOption[], chosen };
        })
        .filter((m): m is PlanMeal => m !== null);
      return { label: typeof day.label === "string" ? day.label : "Today", meals };
    })
    .filter((d) => d.meals.length > 0);
}

/** Next option for "Swap" (wraps around). Null when the meal has only one option. */
export function swapIndex(meal: PlanMeal): number | null {
  return meal.options.length > 1 ? (meal.chosen + 1) % meal.options.length : null;
}

/** Where "Order" goes for one meal: the chef's storefront or the Fruit & Blend shop. */
export function orderHref(o: PlanOption): string | null {
  if (!o.kitchenId || !o.kitchenKind) return null;
  return o.kitchenKind === "chef" ? `/chefs/${o.kitchenId}` : `/fruit-and-blend/${o.kitchenId}`;
}

// Errors ------------------------------------------------------------------------------------------------

const MESSAGES: Record<string, string> = {
  not_signed_in: "Please sign in again.",
  nutri_off: "Nutri is taking a break right now. Please try again later.",
  nutri_daily_limit: "You've used all of today's Nutri messages. They reset at midnight.",
  not_configured: "Nutri isn't set up yet. Please try again later.",
  ai_busy: "Nutri is busy right now. Please try again in a minute.",
  ai_failed: "Nutri couldn't answer that. Please try again.",
  question_empty: "Type a question first.",
  question_too_long: `Please keep your question under ${MAX_QUESTION} characters.`,
  photo_missing: "Choose a photo of your food first.",
  photo_type: "That photo type isn't supported. Please use a JPG, PNG or WebP photo.",
  photo_too_big: "That photo is too large. Please try another one.",
  scan_missing: "We couldn't find that scan.",
  plan_missing: "We couldn't find that plan.",
  save_failed: "Couldn't save that. Please try again.",
};

export function nutriErrorMessage(code: string): string {
  return MESSAGES[code] ?? "Something went wrong. Please try again.";
}

export function isKnownNutriError(code: string): boolean {
  return code in MESSAGES;
}

/** "29 of 30 left today" style line, or null when there's nothing useful to say. */
export function turnsLeftLine(limit: number, used: number): string | null {
  const left = Math.max(limit - used, 0);
  if (left === 0) return "No Nutri messages left today. They reset at midnight.";
  if (left <= 5) return `${left} Nutri ${left === 1 ? "message" : "messages"} left today`;
  return null;
}

/**
 * Dietitian goal filter (the slug on /dietitians) for the person's condition goal, or null when
 * they have none: blood sugar goes to diabetes care, heart health to heart health.
 */
export function referralGoal(health: Pick<HealthProfile, "goals"> | null): "diabetes" | "heart" | null {
  if (!health) return null;
  if (health.goals.includes("manage_blood_sugar")) return "diabetes";
  if (health.goals.includes("heart_health")) return "heart";
  return null;
}
