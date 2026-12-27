import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cleanAvoided, cleanGoals, type ActivityLevel, type GoalId, type Sex } from "./core";

export type HealthProfile = {
  goals: GoalId[];
  avoidedFoods: string[];
  age: number | null;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel | null;
  onboardedAt: string | null;
};

export type OnboardingState = {
  fullName: string | null;
  deliveryArea: string | null;
  hasPoint: boolean;
  completedAt: string | null;
  health: HealthProfile | null;
};

/**
 * The signed-in person's onboarding answers. Health data is read through row-level security
 * as that person: only the owner can read their health profile (never admins or dietitians).
 */
export async function getOnboardingState(userId: string): Promise<OnboardingState> {
  const supabase = await createClient();
  const [profile, health] = await Promise.all([
    supabase.from("profiles").select("full_name, delivery_area, delivery_lat, onboarding_completed_at").eq("id", userId).maybeSingle(),
    getHealthProfile(userId),
  ]);
  if (profile.error) throw new Error(`Could not load profile: ${profile.error.message}`);
  return {
    fullName: profile.data?.full_name ?? null,
    deliveryArea: profile.data?.delivery_area ?? null,
    hasPoint: profile.data?.delivery_lat != null,
    completedAt: profile.data?.onboarding_completed_at ?? null,
    health,
  };
}

export async function getHealthProfile(userId: string): Promise<HealthProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("health_profiles")
    .select("goals, avoided_foods, age, sex, height_cm, weight_kg, activity_level, onboarded_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load health goals: ${error.message}`);
  if (!data) return null;
  return {
    goals: cleanGoals(data.goals ?? []),
    avoidedFoods: cleanAvoided(data.avoided_foods ?? []),
    age: data.age,
    sex: (data.sex as Sex | null) ?? null,
    heightCm: data.height_cm == null ? null : Number(data.height_cm),
    weightKg: data.weight_kg == null ? null : Number(data.weight_kg),
    activityLevel: (data.activity_level as ActivityLevel | null) ?? null,
    onboardedAt: data.onboarded_at,
  };
}

/** Has this person finished (or skipped) onboarding? Used right after sign-in. */
export async function onboardingCompletedAt(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("onboarding_completed_at").eq("id", userId).maybeSingle();
  // If the read fails, treat as done: never trap someone in onboarding.
  return data ? data.onboarding_completed_at : "unknown";
}
