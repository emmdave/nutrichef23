"use client";

import { useActionState } from "react";
import { saveDetailsStep, saveWorkStep, submitApplication, type StepFormState } from "@/lib/applications/actions";
import { ROLE_FORMS, type FieldDef, type StepId } from "@/lib/applications/core";
import type { ApplicableRole } from "@/lib/roles";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { BottomActionBar } from "@/components/ui/top-bar";

const initial: StepFormState = { message: null, errors: {}, values: {} };

const ACTIONS = { details: saveDetailsStep, work: saveWorkStep, payout: submitApplication } as const;

/** Details, role questions or payout: one form per step, saved on Continue. */
export function ApplicationStep({
  role,
  step,
  defaults,
  missingDocs,
}: {
  role: ApplicableRole;
  step: Exclude<StepId, "documents">;
  defaults: Record<string, string>;
  missingDocs: boolean;
}) {
  const [state, action] = useActionState(ACTIONS[step].bind(null, role), initial);
  const v = { ...defaults, ...state.values };
  const e = state.errors;
  const form = ROLE_FORMS[role];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {step === "details" ? (
        <>
          <Heading title="Your details" lead="As they appear on your ID. Only NutriChef's verification team sees them." />
          <TextField name="full_name" label="Full name" autoComplete="name" defaultValue={v.full_name} error={e.full_name} maxLength={80} />
          <TextField name="phone" label="Phone number" prefix="+234" inputMode="tel" autoComplete="tel-national" defaultValue={v.phone?.replace(/^\+234/, "")} error={e.phone} placeholder="801 234 5678" />
          <TextField name="email" label="Email (optional)" type="email" autoComplete="email" defaultValue={v.email} error={e.email} />
          <TextField name="date_of_birth" label="Date of birth" type="date" defaultValue={v.date_of_birth} error={e.date_of_birth} />
          <TextAreaField name="address" label="Home address" autoComplete="street-address" defaultValue={v.address} error={e.address} maxLength={200} rows={2} />
        </>
      ) : step === "work" ? (
        <>
          <Heading title={form.workHeading} lead="Customers see your name and description once you're approved." />
          {form.workFields.map((f) => (
            <WorkField key={f.name} field={f} value={v[f.name]} error={e[f.name]} />
          ))}
        </>
      ) : (
        <>
          <Heading title="Where should we pay you?" lead="Earnings go to this account. It must be in your own name." />
          <TextField name="bank_name" label="Bank" defaultValue={v.bank_name} error={e.bank_name} placeholder="e.g. GTBank" maxLength={60} />
          <TextField name="account_number" label="Account number" inputMode="numeric" defaultValue={v.account_number} error={e.account_number} maxLength={10} />
          <TextField name="account_name" label="Account name" defaultValue={v.account_name} error={e.account_name} maxLength={80} />
          <Checkbox name="agree" label="My answers and documents are true, and I agree to NutriChef's partner terms." />
          {e.agree ? <p className="-mt-2 text-xs font-semibold text-danger">{e.agree}</p> : null}
          {missingDocs ? (
            <Banner tone="attention" href={`?step=documents`}>
              You haven&apos;t added any documents yet.
            </Banner>
          ) : null}
        </>
      )}

      {state.message ? (
        <Banner tone={state.message.startsWith("Your payout") ? "attention" : "danger"} role="alert">
          {state.message}
        </Banner>
      ) : null}

      <BottomActionBar>
        <SubmitButton className={buttonClasses({ size: "xl", block: true })}>{step === "payout" ? "Send application" : "Continue"}</SubmitButton>
      </BottomActionBar>
    </form>
  );
}

function Heading({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="mb-1">
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.01em] text-ink">{title}</h2>
      <p className="mt-1.5 text-sm text-muted">{lead}</p>
    </div>
  );
}

function WorkField({ field: f, value, error }: { field: FieldDef; value?: string; error?: string }) {
  const label = f.required ? f.label : `${f.label} (optional)`;
  if (f.kind === "textarea") {
    return <TextAreaField name={f.name} label={label} defaultValue={value} error={error} maxLength={f.max} placeholder={f.placeholder} hint={f.hint} />;
  }
  if (f.kind === "select") {
    return (
      <SelectField name={f.name} label={label} defaultValue={value ?? ""} error={error} hint={f.hint}>
        <option value="" disabled>
          Choose…
        </option>
        {f.options?.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </SelectField>
    );
  }
  return (
    <TextField
      name={f.name}
      label={label}
      defaultValue={value}
      error={error}
      hint={f.hint}
      placeholder={f.placeholder}
      maxLength={f.kind === "number" ? 2 : f.max}
      inputMode={f.kind === "number" ? "numeric" : undefined}
    />
  );
}
