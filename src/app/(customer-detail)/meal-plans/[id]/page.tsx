import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { MealPlanView } from "@/components/messages/meal-plan-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getMyMealPlan } from "@/lib/messages/server";

// Customer · a meal plan from their dietitian (only once it was sent).
export default function MealPlanPage({ params }: PageProps<"/meal-plans/[id]">) {
  return (
    <RoleScreen role="customer">
      <Plan params={params} />
    </RoleScreen>
  );
}

async function Plan({ params }: { params: PageProps<"/meal-plans/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const plan = await getMyMealPlan(access.session.userId, id);
  if (!plan) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/messages" title="Meal plan" />
      <MealPlanView plan={plan} now={new Date()} />
    </main>
  );
}
