"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { checkAccess } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { APPLY_COPY, isApplicableRole, isAppRole } from "@/lib/roles";
import { safeNextPath } from "@/lib/auth/redirects";
import { cleanArea, cleanAvoided, cleanGoals, cleanPoint, validateBody, type BodyErrors } from "./core";

/** "I want to eat well": on to the goals step. */
export async function chooseEatWell(next: string | null) {
  const access = await checkAccess("customer");
  if (!access.ok) redirect("/sign-in");
  const supabase = await createClient();
  await supabase.from("profiles").update({ onboarding_step: "goals" }).eq("id", access.session.userId);
  const safe = safeNextPath(next);
  redirect(safe ? `/onboarding/goals?next=${encodeURIComponent(safe)}` : "/onboarding/goals");
}

/**
 * "Cook as a chef" and the other work roles: onboarding is done (they can always order food),
 * and the application form opens. The role comes from the browser, so it is checked here.
 */
export async function chooseWorkRole(role: string) {
  const access = await checkAccess("customer");
  if (!access.ok) redirect("/sign-in");
  if (!isAppRole(role) || !isApplicableRole(role)) throw new Error("Unknown role.");
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({ onboarding_step: `apply:${role}`, onboarding_completed_at: new Date().toISOString() })
    .eq("id", access.session.userId);
  redirect(`/apply/${APPLY_COPY[role].slug}`);
}

/** "Skip": finish onboarding without answers. Goals can be added later from Profile. */
export async function skipOnboarding(next: string | null) {
  const access = await checkAccess("customer");
  if (!access.ok) redirect("/sign-in");
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({ onboarding_step: "skipped", onboarding_completed_at: new Date().toISOString() })
    .eq("id", access.session.userId);
  redirect(safeNextPath(next) ?? "/");
}

export type GoalsFormState = { message: string | null; errors: { fullName?: string; area?: string } };

/** "Start exploring": save name, delivery area and goals, then open Home. */
export async function saveOnboardingGoals(_prev: GoalsFormState, form: FormData): Promise<GoalsFormState> {
  const access = await checkAccess("customer");
  if (!access.ok) return { message: "Please sign in again.", errors: {} };
  const { session } = access;

  const errors: GoalsFormState["errors"] = {};
  const rawName = form.get("fullName");
  const fullName = typeof rawName === "string" ? rawName.replace(/[\u0000-\u001f<>]/g, "").trim().replace(/\s+/g, " ").slice(0, 80) : "";
  if (!session.fullName && rawName !== null && fullName.length < 2) errors.fullName = "Enter your name.";

  const point = cleanPoint(form.get("lat"), form.get("lng"));
  const typedArea = cleanArea(form.get("area"));
  const area = typedArea ?? (point ? "Current location" : null);
  if (form.get("area") && !typedArea) errors.area = "Enter an area, e.g. Yaba.";
  if (Object.keys(errors).length) return { message: null, errors };

  const goals = cleanGoals(form.getAll("goals"));
  const avoided = cleanAvoided(form.getAll("avoid"));
  const now = new Date().toISOString();

  const supabase = await createClient();
  const health = await supabase
    .from("health_profiles")
    .upsert({ goals, avoided_foods: avoided, onboarded_at: now }, { onConflict: "user_id" });
  if (health.error) {
    console.error("saveOnboardingGoals: health profile", health.error.code);
    return { message: "Couldn't save your goals. Please try again.", errors: {} };
  }

  const profile = await supabase
    .from("profiles")
    .update({
      ...(fullName && !session.fullName ? { full_name: fullName } : {}),
      ...(area ? { delivery_area: area, delivery_lat: point?.lat ?? null, delivery_lng: point?.lng ?? null } : {}),
      onboarding_step: "done",
      onboarding_completed_at: now,
    })
    .eq("id", session.userId);
  if (profile.error) {
    console.error("saveOnboardingGoals: profile", profile.error.code);
    return { message: "Couldn't save your details. Please try again.", errors: {} };
  }
  const next = form.get("next");
  redirect(safeNextPath(typeof next === "string" ? next : null) ?? "/");
}

export type HealthFormState = { message: string | null; saved: boolean; errors: BodyErrors };

/** Profile · Health goals: change goals, foods to avoid and optional body details. */
export async function saveHealthProfile(_prev: HealthFormState, form: FormData): Promise<HealthFormState> {
  const access = await checkAccess("customer");
  if (!access.ok) return { message: "Please sign in again.", saved: false, errors: {} };

  const { value, errors } = validateBody({
    age: form.get("age"),
    sex: form.get("sex"),
    heightCm: form.get("heightCm"),
    weightKg: form.get("weightKg"),
    activityLevel: form.get("activityLevel"),
  });
  if (Object.keys(errors).length) return { message: null, saved: false, errors };

  const supabase = await createClient();
  const { error } = await supabase.from("health_profiles").upsert(
    {
      goals: cleanGoals(form.getAll("goals")),
      avoided_foods: cleanAvoided(form.getAll("avoid")),
      age: value.age,
      sex: value.sex,
      height_cm: value.heightCm,
      weight_kg: value.weightKg,
      activity_level: value.activityLevel,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    console.error("saveHealthProfile", error.code);
    return { message: "Couldn't save. Please try again.", saved: false, errors: {} };
  }
  refresh();
  return { message: null, saved: true, errors: {} };
}

/** Remove every health answer the customer has given. */
export async function clearHealthProfile() {
  const access = await checkAccess("customer");
  if (!access.ok) redirect("/sign-in");
  const supabase = await createClient();
  const { error } = await supabase.from("health_profiles").delete().eq("user_id", access.session.userId);
  if (error) throw new Error("Couldn't remove your health details. Please try again.");
  redirect("/profile/health?cleared=1");
}
