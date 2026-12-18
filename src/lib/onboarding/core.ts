// Onboarding and health goals: pure rules, shared by pages, actions and tests.
import type { AppRole } from "@/lib/roles";

/** Goals a customer can pick. Keep in step with the health_profiles_known_goals check in the database. */
export const GOALS = [
  { id: "eat_healthier", label: "Eat healthier" },
  { id: "lose_weight", label: "Lose weight" },
  { id: "manage_blood_sugar", label: "Manage blood sugar" },
  { id: "build_muscle", label: "Build muscle" },
  { id: "save_time", label: "Save time on cooking" },
  { id: "gain_weight", label: "Gain weight" },
  { id: "heart_health", label: "Heart health" },
] as const;
export type GoalId = (typeof GOALS)[number]["id"];

/** The five goals the onboarding screen shows (the rest are on Profile · Health goals). */
export const ONBOARDING_GOALS: readonly GoalId[] = ["eat_healthier", "lose_weight", "manage_blood_sugar", "build_muscle", "save_time"];

/**
 * Goals that touch a health condition. Nutri and the app don't advise on these: the customer is
 * pointed to a licensed dietitian instead.
 */
export const CONDITION_GOALS: readonly GoalId[] = ["manage_blood_sugar", "heart_health"];

/** Foods offered as quick picks for "Anything you don't eat?". */
export const AVOID_OPTIONS = ["Pork", "Beef", "Seafood", "Nuts", "Dairy", "Eggs", "Gluten", "Vegetarian only", "Vegan only"] as const;
export const ONBOARDING_AVOIDS = ["Pork", "Seafood", "Nuts", "Dairy", "Vegetarian only"] as const;

export const MAX_AVOIDED = 20;
const MAX_AVOID_LENGTH = 30;

export const ACTIVITY_LEVELS = [
  { id: "sedentary", label: "Mostly sitting" },
  { id: "light", label: "Lightly active" },
  { id: "moderate", label: "Moderately active" },
  { id: "active", label: "Active" },
  { id: "very_active", label: "Very active" },
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]["id"];

export const SEX_OPTIONS = [
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
  { id: "other", label: "Other" },
  { id: "prefer_not_to_say", label: "Prefer not to say" },
] as const;
export type Sex = (typeof SEX_OPTIONS)[number]["id"];

export function isGoalId(value: unknown): value is GoalId {
  return typeof value === "string" && GOALS.some((g) => g.id === value);
}

export function goalLabel(id: string): string {
  return GOALS.find((g) => g.id === id)?.label ?? id;
}

/** Known goals only, each once, in list order. */
export function cleanGoals(values: unknown[]): GoalId[] {
  const picked = new Set(values.filter(isGoalId));
  return GOALS.map((g) => g.id).filter((id) => picked.has(id));
}

/** Foods to avoid: trimmed, short, no duplicates (case-insensitive), at most MAX_AVOIDED. */
export function cleanAvoided(values: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of values) {
    if (typeof v !== "string") continue;
    const text = v.replace(/[\u0000-\u001f<>]/g, "").trim().replace(/\s+/g, " ").slice(0, MAX_AVOID_LENGTH);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= MAX_AVOIDED) break;
  }
  return out;
}

/** True when a goal needs a dietitian rather than app or Nutri advice. */
export function needsDietitian(goals: readonly string[]): boolean {
  return goals.some((g) => (CONDITION_GOALS as readonly string[]).includes(g));
}

/** Delivery area typed on onboarding ("Yaba", "Lekki Phase 1"). Null when empty or unusable. */
export function cleanArea(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f<>]/g, "").trim().replace(/\s+/g, " ").slice(0, 80);
  return text.length >= 2 ? text : null;
}

/** A map point from the browser, or null. Both parts must be numbers in range. */
export function cleanPoint(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const a = typeof lat === "string" && lat.trim() !== "" ? Number(lat) : typeof lat === "number" ? lat : NaN;
  const b = typeof lng === "string" && lng.trim() !== "" ? Number(lng) : typeof lng === "number" ? lng : NaN;
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { lat: Math.round(a * 1e5) / 1e5, lng: Math.round(b * 1e5) / 1e5 };
}

export type BodyDetails = {
  age: number | null;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel | null;
};
export type BodyErrors = Partial<Record<keyof BodyDetails, string>>;

/** Optional body details on Profile · Health goals. Empty fields are fine; bad ones get a message. */
export function validateBody(raw: Partial<Record<keyof BodyDetails, unknown>>): { value: BodyDetails; errors: BodyErrors } {
  const errors: BodyErrors = {};
  const num = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? Number(v.trim()) : null);

  const age = num(raw.age);
  if (age !== null && (!Number.isInteger(age) || age < 13 || age > 120)) errors.age = "Enter your age in years (13 or over).";
  const height = num(raw.heightCm);
  if (height !== null && (!Number.isFinite(height) || height < 50 || height > 250)) errors.heightCm = "Enter your height in cm, e.g. 170.";
  const weight = num(raw.weightKg);
  if (weight !== null && (!Number.isFinite(weight) || weight < 20 || weight > 400)) errors.weightKg = "Enter your weight in kg, e.g. 72.";

  const sex = SEX_OPTIONS.some((s) => s.id === raw.sex) ? (raw.sex as Sex) : null;
  const activityLevel = ACTIVITY_LEVELS.some((a) => a.id === raw.activityLevel) ? (raw.activityLevel as ActivityLevel) : null;

  return {
    value: {
      age: errors.age ? null : age,
      sex,
      heightCm: errors.heightCm || height === null ? null : Math.round(height * 10) / 10,
      weightKg: errors.weightKg || weight === null ? null : Math.round(weight * 10) / 10,
      activityLevel,
    },
    errors,
  };
}

/**
 * Whether to send someone to onboarding after sign-in: only new customers. Anyone who already
 * finished (or skipped) it, or who already holds a work role, goes straight to their app.
 */
export function needsOnboarding(opts: { completedAt: string | null; roles: readonly AppRole[] }): boolean {
  if (opts.completedAt) return false;
  return opts.roles.every((r) => r === "customer");
}

/** First name for "Let's set you up, David". */
export function firstName(fullName: string | null | undefined): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first ? first.slice(0, 40) : null;
}
