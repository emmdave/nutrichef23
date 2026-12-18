import { RoleScreen } from "@/components/auth/role-screen";
import { NutriHeader } from "@/components/nutri/parts";
import { PlanView } from "@/components/nutri/plan-view";
import { checkAccess } from "@/lib/auth/session";
import { loadNutriBasics } from "@/lib/nutri/basics";
import { getLatestPlan } from "@/lib/nutri/server";

// Customer · Meal plan (canvas: Nutri meal plan). Plans dietitians send are on /meal-plans/[id].
export default function PlanPage() {
  return (
    <RoleScreen role="customer">
      <Plan />
    </RoleScreen>
  );
}

async function Plan() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const [basics, plan] = await Promise.all([loadNutriBasics(userId), getLatestPlan(userId)]);
  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <NutriHeader subtitle="Meal plan" backHref="/nutri" />
      <PlanView plan={plan} turnsLine={basics.turnsLine} canAsk={basics.canAsk} dietitian={basics.dietitian} conditionGoal={basics.conditionGoal} />
    </main>
  );
}
