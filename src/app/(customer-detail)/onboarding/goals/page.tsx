import type { Metadata } from "next";
import { RoleScreen } from "@/components/auth/role-screen";
import { GoalsForm } from "@/components/onboarding/goals-form";
import { checkAccess } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirects";
import { firstParam } from "@/lib/marketplace/format";
import { getOnboardingState } from "@/lib/onboarding/server";
import { firstName } from "@/lib/onboarding/core";

export const metadata: Metadata = { title: "Your goals · NutriChef" };

// Onboarding step 2 (canvas: "Customer goals"): delivery area, goals, foods to avoid.
export default function OnboardingGoalsPage({ searchParams }: PageProps<"/onboarding/goals">) {
  return (
    <RoleScreen role="customer">
      <Body searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/onboarding/goals">["searchParams"] }) {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const next = safeNextPath(firstParam((await searchParams).next));
  const state = await getOnboardingState(access.session.userId);
  return (
    <GoalsForm
      name={firstName(state.fullName)}
      area={state.deliveryArea}
      goals={state.health?.goals ?? []}
      avoided={state.health?.avoidedFoods ?? []}
      next={next}
    />
  );
}
