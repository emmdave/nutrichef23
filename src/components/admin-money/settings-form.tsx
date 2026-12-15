"use client";

import { useActionState, useRef } from "react";
import { saveSettings, type SettingsFormState } from "@/lib/admin-money/actions";
import type { Settings, SettingsField } from "@/lib/admin-money/core";
import { AdminHeader } from "@/components/admin-records/admin-header";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const INITIAL: SettingsFormState = { message: null, saved: false, errors: {} };

function listWords(words: string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

const RATE_NAMES: Record<string, string> = { chef: "chef", fruit_and_blend: "Fruit & Blend", dietitian: "dietitian", rider: "rider" };

/** Fees & settings form: platform fees, delivery & dispatch, verification. One audited save. */
export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action] = useActionState(saveSettings, INITIAL);
  const form = useRef<HTMLFormElement>(null);
  const e = state.errors;
  const unconfirmed = settings.unconfirmed;

  const field = (name: SettingsField, label: string, value: number, extra: { prefix?: string; suffix?: string; hint?: string; inputMode?: "numeric" | "decimal" }) => (
    <TextField
      label={label}
      name={name}
      defaultValue={value.toLocaleString("en-NG", { maximumFractionDigits: 2 })}
      inputMode={extra.inputMode ?? "numeric"}
      prefix={extra.prefix}
      suffix={extra.suffix}
      hint={extra.hint}
      error={e[name]}
      autoComplete="off"
    />
  );

  return (
    <form ref={form} action={action} noValidate>
      <AdminHeader
        title="Fees & settings"
        description="Changes apply from the moment you save and are recorded in the audit log"
        actions={
          <>
            <Button variant="secondary" size="md" onClick={() => form.current?.reset()}>
              Discard
            </Button>
            <SubmitButton className={buttonClasses({ size: "md" })}>Save changes</SubmitButton>
          </>
        }
      />

      {state.message ? (
        <Banner tone={state.saved ? "info" : "danger"} role={state.saved ? "status" : "alert"} className="mb-4">
          {state.message}
        </Banner>
      ) : null}

      <section className="rounded-card-lg border border-border bg-card p-5" aria-labelledby="fees-title">
        <h2 id="fees-title" className="text-base font-bold text-ink">
          Platform fees
        </h2>
        <p className="text-[13px] text-muted">What NutriChef keeps from each sale</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {field("chefRate", "Chef commission", settings.chefRate, { suffix: "%", inputMode: "decimal" })}
          {field("fruitAndBlendRate", "Fruit & Blend commission", settings.fruitAndBlendRate, { suffix: "%", inputMode: "decimal" })}
          {field("dietitianRate", "Dietitian commission", settings.dietitianRate, { suffix: "%", inputMode: "decimal" })}
          {field("serviceFee", "Customer service fee", settings.serviceFee, {
            prefix: settings.serviceFeeIsPercent ? undefined : "₦",
            suffix: settings.serviceFeeIsPercent ? "%" : undefined,
          })}
        </div>
        {unconfirmed.length ? (
          <div className="mt-4 rounded-card bg-warning-soft px-4 py-3">
            <p className="text-[13px] text-warning-ink">
              Not agreed yet: the {listWords(unconfirmed.map((r) => RATE_NAMES[r] ?? r))} rate{unconfirmed.length > 1 ? "s were" : " was"} set as
              a starting guess. The service fee and delivery settings are from the design.
            </p>
            <Checkbox className="mt-2" name="confirmRates" label="These commission rates are agreed" description="Ticking this and saving marks every rate as confirmed." />
          </div>
        ) : null}
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-card-lg border border-border bg-card p-5" aria-labelledby="dispatch-title">
          <h2 id="dispatch-title" className="text-base font-bold text-ink">
            Delivery &amp; dispatch
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field("deliveryBaseFee", "Base delivery fee", settings.deliveryBaseFee, { prefix: "₦", hint: "Also the lowest fee" })}
            {field("riderShare", "Rider's share", settings.riderShare, { suffix: "%", inputMode: "decimal", hint: "Of the delivery fee" })}
            {field("riderOfferSecs", "Time to accept an offer", settings.riderOfferSecs, { suffix: "sec" })}
            {field("alertAfterOffers", "Alert admin after", settings.alertAfterOffers, { suffix: "offers" })}
          </div>
          <p className="mt-3 text-xs text-muted">
            Offers go to one rider at a time. After this many unanswered offers (or 15 minutes), operations and the customer are told once.
          </p>
        </section>

        <section className="rounded-card-lg border border-border bg-card p-5" aria-labelledby="verification-title">
          <h2 id="verification-title" className="text-base font-bold text-ink">
            Verification
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field("reminderDays", "Remind owners before expiry", settings.reminderDays, { suffix: "days" })}
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-ink" id="hide-label">
                Hide store when documents expire
              </span>
              <div className="flex min-h-12 items-center rounded-input border border-border bg-card px-3.5">
                <Checkbox name="hideOnExpiry" defaultChecked={settings.hideOnExpiry} label="On" aria-labelledby="hide-label" />
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-muted">
            Required documents: chefs (ID, health certificate, kitchen photos), vendors (ID, health certificate), riders (ID, licence, bike papers),
            dietitians (ID, licence). Reminders and hiding a store aren&apos;t switched on yet; these values are saved for when they are.
          </p>
        </section>
      </div>
    </form>
  );
}
