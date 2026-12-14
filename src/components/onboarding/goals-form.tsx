"use client";

import { useActionState, useState } from "react";
import { Check, LoaderCircle, LocateFixed } from "lucide-react";
import { saveOnboardingGoals, skipOnboarding, type GoalsFormState } from "@/lib/onboarding/actions";
import { ONBOARDING_AVOIDS, ONBOARDING_GOALS, type GoalId } from "@/lib/onboarding/core";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { SearchField, TextField } from "@/components/ui/field";
import { StepBars } from "@/components/ui/progress";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";
import { AvoidPicker, GoalPicker } from "./health-pickers";

const initial: GoalsFormState = { message: null, errors: {} };

type Locating = { state: "idle" | "busy" | "done" | "failed"; lat?: number; lng?: number; message?: string };

/** Onboarding · Customer goals ("Let's set you up, David"). */
export function GoalsForm({
  name,
  area,
  goals,
  avoided,
  next,
}: {
  name: string | null;
  area: string | null;
  goals: GoalId[];
  avoided: string[];
  next: string | null;
}) {
  const [state, action] = useActionState(saveOnboardingGoals, initial);
  const [loc, setLoc] = useState<Locating>({ state: "idle" });

  function locate() {
    if (!("geolocation" in navigator)) {
      setLoc({ state: "failed", message: "This browser can't share your location. Type your area instead." });
      return;
    }
    setLoc({ state: "busy" });
    navigator.geolocation.getCurrentPosition(
      (pos) => setLoc({ state: "done", lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setLoc({ state: "failed", message: "We couldn't get your location. Type your area instead." }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  return (
    <main className="flex flex-1 flex-col px-5 pt-5 pb-32">
      <div className="flex items-center gap-4">
        <StepBars total={2} current={2} className="flex-1" />
        <form action={skipOnboarding.bind(null, next)}>
          <SubmitButton className="min-h-11 px-1 text-sm font-semibold text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary">
            Skip
          </SubmitButton>
        </form>
      </div>

      <h1 className="mt-6 text-[28px] leading-tight font-extrabold tracking-[-0.01em] text-ink">
        {name ? `Let's set you up, ${name}` : "Let's set you up"}
      </h1>
      <p className="mt-2 text-[15px] text-muted">We&apos;ll show chefs near you and meals that fit your goals.</p>

      <form action={action} className="mt-6 flex flex-col gap-7" noValidate>
        {next ? <input type="hidden" name="next" value={next} /> : null}

        {!name ? (
          <TextField
            name="fullName"
            label="What should we call you?"
            autoComplete="name"
            placeholder="Your name"
            maxLength={80}
            error={state.errors.fullName}
          />
        ) : null}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-[17px] font-extrabold text-ink">Where should we deliver?</legend>
          <button
            type="button"
            onClick={locate}
            disabled={loc.state === "busy"}
            aria-live="polite"
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-card border-2 border-primary bg-mint/50 text-[15px] font-bold text-primary outline-none transition-colors hover:bg-mint focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {loc.state === "busy" ? (
              <LoaderCircle className="size-5 animate-spin" aria-hidden />
            ) : loc.state === "done" ? (
              <Check className="size-5" aria-hidden />
            ) : (
              <LocateFixed className="size-5" aria-hidden />
            )}
            {loc.state === "done" ? "Location pinned" : loc.state === "busy" ? "Finding you…" : "Use my current location"}
          </button>
          {loc.state === "done" ? (
            <>
              <input type="hidden" name="lat" value={loc.lat} />
              <input type="hidden" name="lng" value={loc.lng} />
            </>
          ) : null}
          {loc.state === "failed" ? <p className="text-xs font-semibold text-danger">{loc.message}</p> : null}
          <SearchField
            label="Or type your area"
            name="area"
            defaultValue={area && area !== "Current location" ? area : ""}
            placeholder="Or type your area, e.g. Yaba"
            autoComplete="address-level2"
            maxLength={80}
            aria-invalid={state.errors.area ? true : undefined}
          />
          {state.errors.area ? <p className="text-xs font-semibold text-danger">{state.errors.area}</p> : null}
          <p className="text-xs text-muted">You&apos;ll add your full street address at checkout.</p>
        </fieldset>

        <GoalPicker options={ONBOARDING_GOALS} initial={goals} />
        <AvoidPicker options={ONBOARDING_AVOIDS} initial={avoided} />

        {state.message ? (
          <Banner tone="danger" role="alert">
            {state.message}
          </Banner>
        ) : null}

        <BottomActionBar>
          <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Start exploring</SubmitButton>
        </BottomActionBar>
      </form>
    </main>
  );
}
