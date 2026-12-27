import "server-only";
import { goalLabel } from "@/lib/onboarding/core";
import { getHealthProfile } from "@/lib/onboarding/server";
import { dailyTarget, referralGoal, turnsLeftLine } from "@/lib/nutri/core";
import { getNutriStatus, suggestDietitian } from "@/lib/nutri/server";

/** What every Nutri screen needs: the person's goals and target, turns left, and a dietitian to suggest. */
export async function loadNutriBasics(userId: string) {
  const [health, status] = await Promise.all([getHealthProfile(userId), getNutriStatus()]);
  const goal = referralGoal(health);
  const dietitian = await suggestDietitian(goal);
  const canAsk = status.enabled && status.used < status.limit;
  return {
    health,
    target: dailyTarget(health),
    conditionGoal: goal,
    dietitian,
    canAsk,
    turnsLine: !status.enabled ? "Nutri is taking a break right now." : turnsLeftLine(status.limit, status.used),
    goalsLine: health ? health.goals.map(goalLabel).join(", ") : null,
  };
}
