"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { clearHealthProfile, saveHealthProfile, type HealthFormState } from "@/lib/onboarding/actions";
import { ACTIVITY_LEVELS, AVOID_OPTIONS, GOALS, SEX_OPTIONS } from "@/lib/onboarding/core";
import type { HealthProfile } from "@/lib/onboarding/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";
import { AvoidPicker, GoalPicker } from "./health-pickers";

const initial: HealthFormState = { message: null, saved: false, errors: {} };

export function HealthForm({ health, cleared }: { health: HealthProfile | null; cleared: boolean }) {
  const [state, action] = useActionState(saveHealthProfile, initial);
  const e = state.errors;

  return (
    <div className="flex flex-col gap-6 px-5">
      <Banner tone="tip" icon={<Lock />}>
        Your goals help us suggest meals. Only you can see them: not chefs, not riders, not NutriChef staff. Dietitians see
        only what you tell them in a consultation.
      </Banner>
      {cleared ? (
        <Banner tone="info" role="status">
          Your health details were removed.
        </Banner>
      ) : null}

      <form action={action} className="flex flex-col gap-7" noValidate>
        <GoalPicker options={GOALS.map((g) => g.id)} initial={health?.goals ?? []} />
        <AvoidPicker options={AVOID_OPTIONS} initial={health?.avoidedFoods ?? []} allowCustom legend="Foods you don't eat" />

        <Card as="section" padding="lg" aria-labelledby="body-details" className="flex flex-col gap-3.5">
          <div>
            <h2 id="body-details" className="text-[17px] font-extrabold text-ink">
              About you <span className="text-[13px] font-semibold text-muted">Optional</span>
            </h2>
            <p className="text-xs text-muted">Helps size portions and calorie targets.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField name="age" label="Age" inputMode="numeric" defaultValue={health?.age ?? ""} error={e.age} />
            <SelectField name="sex" label="Sex" defaultValue={health?.sex ?? ""}>
              <option value="">Not set</option>
              {SEX_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </SelectField>
            <TextField name="heightCm" label="Height" inputMode="decimal" suffix="cm" defaultValue={health?.heightCm ?? ""} error={e.heightCm} />
            <TextField name="weightKg" label="Weight" inputMode="decimal" suffix="kg" defaultValue={health?.weightKg ?? ""} error={e.weightKg} />
          </div>
          <SelectField name="activityLevel" label="How active are you?" defaultValue={health?.activityLevel ?? ""}>
            <option value="">Not set</option>
            {ACTIVITY_LEVELS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </SelectField>
        </Card>

        {state.message ? (
          <Banner tone="danger" role="alert">
            {state.message}
          </Banner>
        ) : state.saved ? (
          <Banner tone="tip" role="status">
            Saved.
          </Banner>
        ) : null}

        <BottomActionBar>
          <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save goals</SubmitButton>
        </BottomActionBar>
      </form>

      {health ? (
        <form action={clearHealthProfile}>
          <SubmitButton className={buttonClasses({ variant: "ghost", block: true, className: "!text-danger" })}>
            Remove my health details
          </SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
