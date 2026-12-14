"use client";

import { useActionState, useState } from "react";
import { Check, MapPin, Plus } from "lucide-react";
import { addAddress, chooseAddress, type AddressFormState } from "@/lib/checkout/actions";
import type { SavedAddress } from "@/lib/checkout/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { TextAreaField, TextField } from "@/components/ui/field";
import { IconTile } from "@/components/ui/list";
import { SubmitButton } from "@/components/ui/submit-button";

const initial: AddressFormState = { errors: {}, message: null, values: {} };

/** Saved addresses to pick from, and a form to add one. Picking or adding goes back to checkout. */
export function AddressPicker({ addresses, defaultName }: { addresses: SavedAddress[]; defaultName: string }) {
  const [adding, setAdding] = useState(addresses.length === 0);
  const [state, action] = useActionState(addAddress, initial);
  const v = state.values;

  return (
    <div className="flex flex-col gap-3 px-5">
      {addresses.length ? (
        <section aria-labelledby="saved" className="flex flex-col gap-2.5">
          <SectionLabel>
            <span id="saved">Saved addresses</span>
          </SectionLabel>
          {addresses.map((a, i) => (
            <form key={a.id} action={chooseAddress.bind(null, a.id)}>
              <button
                type="submit"
                aria-current={i === 0 ? "true" : undefined}
                className={
                  "flex w-full items-center gap-3 rounded-card-lg bg-card p-3.5 text-left outline-none transition-colors hover:bg-mint/30 focus-visible:ring-2 focus-visible:ring-primary " +
                  (i === 0 ? "border-2 border-primary" : "border border-border")
                }
              >
                <IconTile size="lg">
                  <MapPin />
                </IconTile>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-ink">{a.label || "Address"}</span>
                  <span className="block text-xs text-muted">{[a.fullAddress, a.city].filter(Boolean).join(", ")}</span>
                  {a.recipientPhone ? <span className="block text-xs text-muted">{[a.recipientName, a.recipientPhone].filter(Boolean).join(" · ")}</span> : null}
                </span>
                {i === 0 ? <Check className="size-5 shrink-0 text-primary" aria-label="In use" /> : null}
              </button>
            </form>
          ))}
        </section>
      ) : null}

      {adding ? (
        <Card as="section" aria-labelledby="new-address" padding="lg" className="flex flex-col gap-3.5">
          <h2 id="new-address" className="text-[17px] font-extrabold">
            New address
          </h2>
          <form action={action} className="flex flex-col gap-3.5" noValidate>
            <TextField name="label" label="Name it (optional)" placeholder="Home, Office…" defaultValue={v.label} maxLength={30} />
            <TextField
              name="fullAddress"
              label="Street address"
              hint="House number, street and estate."
              autoComplete="street-address"
              defaultValue={v.fullAddress}
              error={state.errors.fullAddress}
              maxLength={200}
              required
            />
            <TextField name="city" label="Area" placeholder="Lekki Phase 1" defaultValue={v.city} error={state.errors.city} maxLength={60} required />
            <TextField name="landmark" label="Nearest landmark (optional)" defaultValue={v.landmark} maxLength={120} />
            <TextField name="recipientName" label="Who receives it" autoComplete="name" defaultValue={v.recipientName ?? defaultName} maxLength={80} />
            <TextField
              name="recipientPhone"
              type="tel"
              label="Phone for the rider"
              hint="e.g. 0803 123 4567"
              autoComplete="tel"
              inputMode="tel"
              defaultValue={v.recipientPhone}
              error={state.errors.recipientPhone}
              maxLength={20}
              required
            />
            <TextAreaField name="instructions" label="Delivery instructions (optional)" rows={2} defaultValue={v.instructions} maxLength={200} />
            {state.message ? (
              <Banner tone="danger" role="alert">
                {state.message}
              </Banner>
            ) : null}
            <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save and use this address</SubmitButton>
          </form>
        </Card>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={buttonClasses({ variant: "secondary", size: "lg", block: true })}>
          <Plus className="size-4" aria-hidden />
          Add a new address
        </button>
      )}
    </div>
  );
}
