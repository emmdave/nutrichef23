"use client";

import { useActionState } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deleteIngredient, saveIngredient, type IngredientFormState } from "@/lib/vendor/actions";
import { INGREDIENT_KINDS, KIND_LABEL, UNITS, formatAmount } from "@/lib/fruit-and-blend/core";
import type { Ingredient } from "@/lib/vendor/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";

/** Add or edit an ingredient: how it is counted, how much there is, and how it shows in build-your-own. */
export function IngredientForm({ ingredient }: { ingredient: Ingredient | null }) {
  const initial: IngredientFormState = {
    message: null,
    errors: {},
    values: ingredient
      ? {
          name: ingredient.name,
          unit: ingredient.unit,
          kind: ingredient.kind,
          stock: formatAmount(ingredient.stock),
          low_at: formatAmount(ingredient.lowAt),
          full_at: formatAmount(ingredient.fullAt),
          portion: formatAmount(ingredient.portion),
          extra_price: ingredient.extraPrice ? String(Math.round(ingredient.extraPrice)) : "",
          calories: ingredient.calories === null ? "" : formatAmount(ingredient.calories),
          in_build_your_own: ingredient.inBuildYourOwn ? "on" : "",
        }
      : { unit: "pieces", kind: "fruit", low_at: "3", full_at: "20", portion: "1", in_build_your_own: "on" },
  };
  const [state, action, saving] = useActionState(saveIngredient.bind(null, ingredient?.id ?? null), initial);
  const v = state.values;
  const e = state.errors;

  return (
    <div className="flex flex-col gap-4 px-5 pb-32">
      <form action={action} id="ingredient-form" className="flex flex-col gap-4" noValidate>
        {state.message ? (
          <Banner tone="danger" role="alert">
            {state.message}
          </Banner>
        ) : null}
        <TextField label="Name" name="name" defaultValue={v.name} error={e.name} maxLength={60} placeholder="Mango" required />
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="What it is" name="kind" defaultValue={v.kind} error={e.kind}>
            {INGREDIENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Counted in" name="unit" defaultValue={v.unit} error={e.unit}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField label="In stock now" name="stock" defaultValue={v.stock} error={e.stock} inputMode="decimal" placeholder="12" />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Warn me at" name="low_at" defaultValue={v.low_at} error={e.low_at} inputMode="decimal" hint="Shows as Low" />
          <TextField label="Full stock" name="full_at" defaultValue={v.full_at} error={e.full_at} inputMode="decimal" hint="Fills the bar" />
        </div>

        <Card padding="lg" className="flex flex-col gap-4">
          <Switch
            name="in_build_your_own"
            label="Offer in build your own"
            description="Customers can pick it when they make their own blend. Not for “Other” ingredients."
            defaultChecked={v.in_build_your_own === "on"}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="One portion uses" name="portion" defaultValue={v.portion} error={e.portion} inputMode="decimal" />
            <TextField label="Extra price" name="extra_price" defaultValue={v.extra_price} error={e.extra_price} prefix="₦" inputMode="numeric" placeholder="0" />
          </div>
          <TextField label="Calories per portion" name="calories" defaultValue={v.calories} error={e.calories} suffix="kcal" inputMode="decimal" />
        </Card>
      </form>

      {ingredient ? (
        <form action={deleteIngredient.bind(null, ingredient.id)} className="flex flex-col gap-2">
          {ingredient.usedBy.length ? (
            <p className="text-xs text-muted">Used in {ingredient.usedBy.join(", ")}. Deleting it removes it from those recipes.</p>
          ) : null}
          <SubmitButton className={buttonClasses({ variant: "danger", block: true })}>
            <Trash2 className="size-4" aria-hidden />
            Delete ingredient
          </SubmitButton>
        </form>
      ) : null}

      <BottomActionBar>
        <button type="submit" form="ingredient-form" disabled={saving} aria-busy={saving} className={buttonClasses({ size: "xl", block: true })}>
          {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {ingredient ? "Save changes" : "Add ingredient"}
        </button>
      </BottomActionBar>
    </div>
  );
}
