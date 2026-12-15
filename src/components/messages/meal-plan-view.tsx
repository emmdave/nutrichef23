import { Salad } from "lucide-react";
import { planHeadline, whenLabel } from "@/lib/dietitian/core";
import type { MyMealPlan } from "@/lib/messages/server";
import { ButtonLink } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { Banner } from "@/components/ui/banner";

/** A meal plan a dietitian sent, read-only for the patient. */
export function MealPlanView({ plan, now }: { plan: MyMealPlan; now: Date }) {
  return (
    <div className="flex flex-col gap-4 px-5 pb-10">
      <Card padding="lg" className="flex flex-col gap-1">
        <p className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">From {plan.dietitianName ?? "your dietitian"}</p>
        <h2 className="text-[19px] font-extrabold text-ink">{planHeadline(plan.title, plan.calories)}</h2>
        <p className="text-xs text-muted">Updated {whenLabel(new Date(plan.updatedAt), now)}</p>
      </Card>
      {!plan.active ? <Banner tone="info">Your dietitian has sent a newer plan since this one.</Banner> : null}
      {plan.instructions ? (
        <Banner tone="tip" title="Guidance">
          <span className="whitespace-pre-wrap">{plan.instructions}</span>
        </Banner>
      ) : null}
      <section className="flex flex-col gap-2" aria-labelledby="day-heading">
        <SectionLabel>
          <span id="day-heading">Every day</span>
        </SectionLabel>
        <Card padding="lg">
          <dl className="flex flex-col divide-y divide-divider">
            {plan.meals.map((m) => (
              <div key={m.slot} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                <dt className="text-xs font-bold text-muted">{m.slot}</dt>
                <dd className="text-sm text-ink">{m.text}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>
      <ButtonLink href="/explore" variant="secondary" block icon={<Salad className="size-4" aria-hidden />}>
        Find meals from NutriChef chefs
      </ButtonLink>
    </div>
  );
}
