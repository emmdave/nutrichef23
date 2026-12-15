"use client";

import { useActionState } from "react";
import { savePlan, type PlanFormState } from "@/lib/dietitian/actions";
import { MEAL_SLOTS } from "@/lib/dietitian/core";
import type { MealPlan } from "@/lib/dietitian/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField, TextField } from "@/components/ui/field";
import { BottomActionBar } from "@/components/ui/top-bar";

/**
 * Write or edit a meal plan for one patient. It stays a draft (the patient can't see it) until it
 * is sent in the chat: "Save and send" does both.
 */
export function PlanForm({ patientId, patientName, plan, canSend }: { patientId: string; patientName: string; plan: MealPlan | null; canSend: boolean }) {
  const values: Record<string, string> = plan
    ? {
        title: plan.title,
        calories: plan.calories === null ? "" : String(plan.calories),
        instructions: plan.instructions ?? "",
        ...Object.fromEntries(plan.meals.map((m) => [`meal:${m.slot}`, m.text])),
      }
    : {};
  const [state, action, saving] = useActionState(savePlan.bind(null, patientId, plan?.id ?? null), { message: null, errors: {}, values } as PlanFormState);
  const v = state.values;

  return (
    <form action={action} className="flex flex-col gap-4 px-5 pb-36" noValidate>
      <p className="text-[13px] text-muted">
        {patientName.split(" ")[0]} sees this plan only once you send it. Write one day; it repeats every day of the plan.
      </p>
      <Card padding="lg" className="flex flex-col gap-4">
        <TextField name="title" label="Plan name" defaultValue={v.title} placeholder="Week 3" maxLength={80} error={state.errors.title} required />
        <TextField
          name="calories"
          label="Calories a day (optional)"
          inputMode="numeric"
          defaultValue={v.calories}
          placeholder="1600"
          suffix="kcal"
          error={state.errors.calories}
        />
        <TextAreaField
          name="instructions"
          label="Guidance (optional)"
          rows={3}
          defaultValue={v.instructions}
          maxLength={1000}
          placeholder="Move dinner to 7:30. Water before each meal."
          error={state.errors.instructions}
        />
      </Card>
      <Card padding="lg" className="flex flex-col gap-4" as="section" aria-labelledby="meals-heading">
        <h2 id="meals-heading" className="text-[15px] font-extrabold text-ink">
          Meals
        </h2>
        {state.errors.meals ? (
          <Banner tone="danger" role="alert">
            {state.errors.meals}
          </Banner>
        ) : null}
        {MEAL_SLOTS.map((slot) => (
          <TextAreaField key={slot} name={`meal:${slot}`} label={slot} rows={2} defaultValue={v[`meal:${slot}`]} maxLength={300} placeholder={PLACEHOLDER[slot]} />
        ))}
      </Card>
      {state.message ? (
        <Banner tone="attention" role="alert">
          {state.message}
        </Banner>
      ) : null}
      <BottomActionBar>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="submit" name="intent" value="save" disabled={saving} className={buttonClasses({ variant: "secondary", block: true })}>
            Save draft
          </button>
          <button type="submit" name="intent" value="send" disabled={saving || !canSend} aria-busy={saving} className={buttonClasses({ variant: "primary", block: true })}>
            Save and send
          </button>
        </div>
      </BottomActionBar>
    </form>
  );
}

const PLACEHOLDER: Record<(typeof MEAL_SLOTS)[number], string> = {
  Breakfast: "Oats with banana and groundnuts",
  "Morning snack": "1 orange",
  Lunch: "Brown rice, vegetable soup, grilled fish",
  "Afternoon snack": "Greek yoghurt",
  Dinner: "Moi moi with garden egg sauce, 7:30 PM",
  "Evening snack": "Handful of groundnuts at 9 PM",
};
