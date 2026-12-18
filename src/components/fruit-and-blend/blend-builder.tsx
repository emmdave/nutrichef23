"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addBlendToCart } from "@/lib/cart/actions";
import { MAX_FRUITS, blendProblem, blendTotals, pickedIds, type BlendIngredient, type BlendPick, type IngredientKind } from "@/lib/fruit-and-blend/core";
import { formatKcal, formatNaira } from "@/lib/format";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ChoiceCard, Switch } from "@/components/ui/controls";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { BottomActionBar, TopBar } from "@/components/ui/top-bar";

/**
 * Build your own blend: one base, up to four fruits and an optional boost. Price and calories update
 * as the customer picks; the cart keeps only the ingredient ids and the server prices it.
 */
export function BlendBuilder({
  shop,
  basePrice,
  ingredients,
}: {
  shop: { id: string; name: string };
  basePrice: number;
  ingredients: BlendIngredient[];
}) {
  const router = useRouter();
  const [pick, setPick] = useState<BlendPick>({ base: null, fruits: [], boost: null });
  const [noSugar, setNoSugar] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [otherKitchen, setOtherKitchen] = useState<string | null>(null);

  const of = (kind: IngredientKind) => ingredients.filter((i) => i.kind === kind);
  const totals = blendTotals(pick, ingredients, basePrice);
  const problem = blendProblem(pick, ingredients);

  function toggleFruit(id: string) {
    setPick((p) => ({ ...p, fruits: p.fruits.includes(id) ? p.fruits.filter((f) => f !== id) : p.fruits.length >= MAX_FRUITS ? p.fruits : [...p.fruits, id] }));
  }

  function add(startNewCart = false) {
    if (problem) return;
    setError(null);
    start(async () => {
      const result = await addBlendToCart({ vendorId: shop.id, ingredientIds: pickedIds(pick), noSugar, quantity, startNewCart });
      if (result.ok) router.push(`/fruit-and-blend/${shop.id}`);
      else if (result.reason === "other-kitchen") setOtherKitchen(result.kitchenName);
      else setError(result.message);
    });
  }

  const extra = (i: BlendIngredient) => [i.extraPrice ? `+${formatNaira(i.extraPrice)}` : null, i.calories ? formatKcal(i.calories) : null].filter(Boolean).join(" · ");

  return (
    <main className="flex flex-1 flex-col pb-40">
      <TopBar backHref={`/fruit-and-blend/${shop.id}`} title="Make your blend" subtitle={shop.name} />
      <div className="flex flex-col gap-3 px-5">
        <Group title="1. Pick a base" hint="Choose one">
          {of("base").map((i) => (
            <ChoiceCard
              key={i.id}
              name="base"
              label={i.name}
              description={i.inStock ? extra(i) || undefined : "Out of stock"}
              disabled={!i.inStock}
              checked={pick.base === i.id}
              onChange={() => setPick((p) => ({ ...p, base: i.id }))}
            />
          ))}
        </Group>

        <Group title="2. Add fruits" hint={`Up to ${MAX_FRUITS} · ${pick.fruits.length} picked`}>
          {of("fruit").map((i) => {
            const checked = pick.fruits.includes(i.id);
            return (
              <ChoiceCard
                key={i.id}
                type="checkbox"
                label={i.name}
                description={i.inStock ? extra(i) || undefined : "Out of stock"}
                disabled={!i.inStock || (!checked && pick.fruits.length >= MAX_FRUITS)}
                checked={checked}
                onChange={() => toggleFruit(i.id)}
              />
            );
          })}
        </Group>

        {of("boost").length ? (
          <Group title="3. A boost?" hint="Optional">
            <ChoiceCard name="boost" label="No boost" checked={pick.boost === null} onChange={() => setPick((p) => ({ ...p, boost: null }))} />
            {of("boost").map((i) => (
              <ChoiceCard
                key={i.id}
                name="boost"
                label={i.name}
                description={i.inStock ? extra(i) || undefined : "Out of stock"}
                disabled={!i.inStock}
                checked={pick.boost === i.id}
                onChange={() => setPick((p) => ({ ...p, boost: i.id }))}
              />
            ))}
          </Group>
        ) : null}

        <Card className="flex flex-col gap-3">
          <Switch label="No added sugar" checked={noSugar} onChange={(e) => setNoSugar(e.currentTarget.checked)} />
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">How many?</span>
            <QuantityStepper label="Custom blend" value={quantity} min={1} max={20} onChange={setQuantity} />
          </div>
        </Card>

        {otherKitchen ? (
          <Banner tone="attention" role="alert" title="Start a new cart?">
            Your cart has food from {otherKitchen}. One order comes from one kitchen.
            <span className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={() => add(true)} loading={pending}>
                Start new cart
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setOtherKitchen(null)}>
                Keep my cart
              </Button>
            </span>
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
      </div>

      <BottomActionBar>
        <p aria-live="polite" className="mb-2 text-center text-xs font-semibold text-muted">
          {problem ?? `${formatKcal(totals.calories)} per cup`}
        </p>
        <Button size="xl" block disabled={Boolean(problem)} loading={pending} onClick={() => add()}>
          Add to cart · {formatNaira(totals.price * quantity)}
        </Button>
      </BottomActionBar>
    </main>
  );
}

function Group({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  const id = title.replace(/\W+/g, "-").toLowerCase();
  return (
    <Card as="section" aria-labelledby={id} className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <SectionLabel as="h2" className="mx-0">
          <span id={id}>{title}</span>
        </SectionLabel>
        <span className="text-xs text-muted">{hint}</span>
      </div>
      <div className="flex flex-col gap-2" role="group" aria-labelledby={id}>
        {children}
      </div>
    </Card>
  );
}
