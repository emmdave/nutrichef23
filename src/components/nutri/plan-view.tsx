"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, SendHorizontal } from "lucide-react";
import { MAX_NOTE, SLOT_LABEL, chosenOption, dayTotals, orderHref, type PlanRequest, type PlanTweak } from "@/lib/nutri/core";
import type { NutriPlan } from "@/lib/nutri/server";
import type { DietitianSummary } from "@/lib/consultations/server";
import { makePlan, swapMeal } from "@/lib/nutri/actions";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses, iconButtonClasses } from "@/components/ui/button";
import { DietitianReferral, Disclaimer, MyBubble, NutriBubble, TurnsLine } from "./parts";

type Result = { ok: true } | { ok: false; message: string };
export type PlanActions = {
  make: (input: { request: PlanRequest; tweak?: PlanTweak; wish?: string }) => Promise<Result>;
  swap: (planId: string, day: number, meal: number) => Promise<Result>;
};
const serverActions: PlanActions = { make: makePlan, swap: swapMeal };

// Soft dish-colour squares from the canvas, by meal slot (no dish photos yet in most menus).
const SLOT_SWATCH = { breakfast: "bg-[#F0E2C2]", lunch: "bg-[#EED9C0]", snack: "bg-[#FCE3C4]", dinner: "bg-[#D9E6D0]" } as const;

/** Meal plan (canvas: Nutri meal plan): today or the week, built from NutriChef dishes, with Swap and Order. */
export function PlanView({
  plan,
  turnsLine,
  canAsk,
  dietitian,
  conditionGoal,
  actions = serverActions,
}: {
  plan: NutriPlan | null;
  turnsLine: string | null;
  canAsk: boolean;
  dietitian: DietitianSummary | null;
  conditionGoal: string | null;
  actions?: PlanActions;
}) {
  const router = useRouter();
  const [day, setDay] = useState(0);
  const [wish, setWish] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const isWeek = (plan?.days.length ?? 0) > 1;

  function make(label: string, input: { request: PlanRequest; tweak?: PlanTweak; wish?: string }) {
    if (busy) return;
    setError(null);
    setAsked(label);
    start(async () => {
      const r = await actions.make(input);
      setAsked(null);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setWish("");
      setDay(0);
      router.refresh();
    });
  }

  function swap(dayIndex: number, mealIndex: number) {
    if (!plan || busy) return;
    setError(null);
    start(async () => {
      const r = await actions.swap(plan.id, dayIndex, mealIndex);
      if (!r.ok) setError(r.message);
      else router.refresh();
    });
  }

  const current = plan?.days[Math.min(day, (plan?.days.length ?? 1) - 1)];
  const totals = current ? dayTotals(current) : null;
  const request: PlanRequest = isWeek ? "week" : "today";

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 pb-5">
        {conditionGoal ? (
          <NutriBubble wide>
            <DietitianReferral dietitian={dietitian} goal={conditionGoal} />
          </NutriBubble>
        ) : null}

        {!plan && !asked ? (
          <>
            <NutriBubble>I can plan your meals for today or the whole week, from dishes NutriChef chefs are cooking now, around your goals and the foods you avoid.</NutriBubble>
            <Button type="button" variant="primary" size="lg" block disabled={!canAsk} onClick={() => make("Plan my meals for today", { request: "today" })}>
              Plan my meals for today
            </Button>
          </>
        ) : null}

        {plan && current && totals && !asked ? (
          <>
            <MyBubble>{isWeek ? "Plan the whole week" : "Plan my meals for today"}</MyBubble>
            <NutriBubble wide className="flex w-full flex-col gap-1.5 p-3.5">
              {plan.intro ? <span>{plan.intro}</span> : null}
              {isWeek ? (
                <div role="tablist" aria-label="Day" className="-mx-1 mt-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                  {plan.days.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      role="tab"
                      aria-selected={i === day}
                      onClick={() => setDay(i)}
                      className={cn(
                        "min-h-8 shrink-0 rounded-full px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        i === day ? "bg-ink text-white" : "border border-border bg-card text-ink",
                      )}
                    >
                      {d.label.slice(0, 3)}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="my-1 flex items-baseline justify-between">
                <span className="text-xs font-bold tracking-[0.04em] text-muted uppercase">
                  {current.label} · {current.meals.length} {current.meals.length === 1 ? "meal" : "meals"}
                </span>
                <span className="text-lg font-extrabold">
                  {totals.unknownCalories ? "≈ " : ""}
                  {totals.calories.toLocaleString("en-NG")} kcal
                </span>
              </div>
              <ul>
                {current.meals.map((meal, i) => {
                  const o = chosenOption(meal);
                  const href = orderHref(o);
                  return (
                    <li key={i} className={cn("flex items-center gap-2.5 py-2.5", i > 0 && "border-t border-[#F0EEE9]")}>
                      <span aria-hidden className={cn("size-12 shrink-0 rounded-input", SLOT_SWATCH[meal.slot])} />
                      <span className="min-w-0 flex-1">
                        <small className="block text-[11px] font-semibold text-muted">
                          {SLOT_LABEL[meal.slot]}
                          {meal.time ? ` · ${meal.time}` : ""}
                          {o.calories != null ? ` · ${o.calories} kcal` : ""}
                        </small>
                        <b className="block text-[13px] leading-tight">{o.name}</b>
                        <small className="block text-[11px] font-semibold text-muted">
                          {o.kitchen ? `${o.kitchen}${o.price != null ? ` · ${formatNaira(o.price)}` : ""}` : "Home idea · not on NutriChef"}
                        </small>
                        {meal.note ? <small className="block text-[11px] text-muted">{meal.note}</small> : null}
                      </span>
                      <span className="flex shrink-0 flex-col gap-1.5">
                        {meal.options.length > 1 ? (
                          <button type="button" disabled={busy} onClick={() => swap(day, i)} className={buttonClasses({ variant: "secondary", size: "sm" })} aria-label={`Swap ${SLOT_LABEL[meal.slot].toLowerCase()}`}>
                            Swap
                          </button>
                        ) : null}
                        {href ? (
                          <Link href={href} className={buttonClasses({ variant: "secondary", size: "sm", className: "border-0 bg-mint text-primary" })} aria-label={`Order ${o.name}`}>
                            Order
                          </Link>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {totals.orderable ? (
                <p className="mt-1.5 rounded-input bg-background px-3 py-2.5 text-[13px]">
                  <b>{formatNaira(totals.price)}</b> for {totals.orderable === current.meals.length ? `${current.label.toLowerCase() === "today" ? "today's" : `${current.label}'s`} meals` : `the ${totals.orderable} NutriChef meals`}, plus delivery.
                  <span className="mt-0.5 block text-[11px] text-muted">Order each meal from its kitchen with Order. Each meal is delivered at its own time.</span>
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-muted">No NutriChef dishes fit yet, so these are simple home ideas.</p>
              )}
            </NutriBubble>
          </>
        ) : null}

        {asked ? (
          <>
            <MyBubble>{asked}</MyBubble>
            <NutriBubble className="text-muted">
              <span role="status">Nutri is planning your meals. This can take up to a minute…</span>
            </NutriBubble>
          </>
        ) : null}

        {plan && !asked ? (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
            <Pill disabled={!canAsk || busy} onClick={() => make(isWeek ? "Plan just today" : "Plan the whole week", { request: isWeek ? "today" : "week" })}>
              {isWeek ? "Just today" : "Plan the whole week"}
            </Pill>
            <Pill disabled={!canAsk || busy} onClick={() => make("Cheaper options", { request, tweak: "cheaper" })}>
              Cheaper options
            </Pill>
            <Pill disabled={!canAsk || busy} onClick={() => make("More protein", { request, tweak: "more_protein" })}>
              More protein
            </Pill>
          </div>
        ) : null}
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-card px-3.5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const w = wish.trim();
            if (w) make(w, { request, wish: w });
          }}
        >
          <Link href="/nutri/scan" aria-label="Send a food photo" title="Send a food photo" className={iconButtonClasses({ tone: "outline", className: "border-0 bg-sunken" })}>
            <Camera className="size-5" aria-hidden />
          </Link>
          <label htmlFor="plan-wish" className="sr-only">
            Tell Nutri what to change
          </label>
          <input
            id="plan-wish"
            value={wish}
            maxLength={MAX_NOTE}
            disabled={!canAsk}
            onChange={(e) => setWish(e.target.value)}
            placeholder="E.g. I don't like beans"
            className="min-h-11 min-w-0 flex-1 rounded-[14px] border border-border bg-background px-3.5 text-sm text-ink outline-none placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canAsk || !wish.trim() || busy}
            aria-label="Send"
            title="Send"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-primary text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <SendHorizontal className="size-5" aria-hidden />
          </button>
        </form>
        <TurnsLine text={turnsLine} />
        <Disclaimer />
      </div>
    </div>
  );
}

function Pill({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[34px] shrink-0 items-center rounded-full border border-border bg-card px-3 text-xs font-bold whitespace-nowrap text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
    >
      {children}
    </button>
  );
}
