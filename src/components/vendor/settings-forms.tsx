"use client";

import { useActionState } from "react";
import { saveBuildYourOwn, saveShopHours, type HoursFormState, type SettingsFormState } from "@/lib/vendor/actions";
import { KIND_LABEL, MAX_FRUITS, type IngredientKind } from "@/lib/fruit-and-blend/core";
import { formatNaira } from "@/lib/format";
import { Banner } from "@/components/ui/banner";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

/** Build your own: the base price (empty turns it off) and what customers can pick from. */
export function BuildYourOwnForm({
  price,
  offered,
}: {
  price: number | null;
  offered: { name: string; kind: IngredientKind; extraPrice: number }[];
}) {
  const [state, action] = useActionState<SettingsFormState, FormData>(saveBuildYourOwn, { message: null, error: null });
  const byKind = (k: IngredientKind) => offered.filter((i) => i.kind === k);
  const missing = (["base", "fruit"] as const).filter((k) => !byKind(k).length);

  return (
    <form action={action} className="flex flex-col gap-5 px-5 pb-10">
      {state.message ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      <p className="text-sm text-muted">
        Customers choose 1 base, 1 to {MAX_FRUITS} fruits and up to 1 boost. They pay the base price plus any extra price you set on an ingredient.
      </p>
      <TextField
        label="Base price"
        hint="Leave empty to turn build your own off."
        name="custom_blend_price"
        defaultValue={price === null ? "" : String(Math.round(price))}
        error={state.error}
        prefix="₦"
        inputMode="numeric"
        placeholder="1500"
      />

      {missing.length ? (
        <Banner tone="attention" title="Customers can't build one yet.">
          Add at least one {missing.map((k) => KIND_LABEL[k].toLowerCase()).join(" and one ")} offered in build your own.
        </Banner>
      ) : null}

      <Card padding="lg" className="flex flex-col gap-3">
        <h2 className="text-sm font-bold text-ink">Offered in build your own</h2>
        {(["base", "fruit", "boost"] as const).map((k) => (
          <div key={k}>
            <p className="text-xs font-bold tracking-[0.04em] text-muted uppercase">{KIND_LABEL[k]}</p>
            <p className="text-sm text-ink">
              {byKind(k).length
                ? byKind(k)
                    .map((i) => (i.extraPrice ? `${i.name} (+${formatNaira(i.extraPrice)})` : i.name))
                    .join(", ")
                : "None yet"}
            </p>
          </div>
        ))}
        <ButtonLink href="/vendor/products" variant="secondary" size="md">
          Change in Ingredients
        </ButtonLink>
      </Card>

      <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save</SubmitButton>
    </form>
  );
}

/** Usual opening and closing time. The Open pill on Today still decides on the day. */
export function ShopHoursForm({ opensAt, closesAt }: { opensAt: string | null; closesAt: string | null }) {
  const [state, action] = useActionState<HoursFormState, FormData>(saveShopHours, { message: null, saved: false });
  return (
    <form action={action} className="flex flex-col gap-5 px-5 pb-10">
      {state.message ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Opens" type="time" name="opens_at" defaultValue={opensAt?.slice(0, 5) ?? "08:00"} />
        <TextField label="Closes" type="time" name="closes_at" defaultValue={closesAt?.slice(0, 5) ?? "20:00"} />
      </div>
      <p className="text-xs text-muted">These are your usual hours, shown to customers. You still open and close the shop from Today.</p>
      <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save hours</SubmitButton>
    </form>
  );
}
