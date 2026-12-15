"use client";

import { useActionState } from "react";
import { saveAvailability, type AvailabilityFormState } from "@/lib/dietitian/actions";
import { DAY_CODES, DURATIONS, NOTICE_HOURS, cleanDays } from "@/lib/dietitian/core";
import type { Practice } from "@/lib/dietitian/server";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { chipClasses } from "@/components/ui/chip";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

/** Weekly availability: working days, hours, session length, booking notice and fee. */
export function AvailabilityForm({ practice }: { practice: Practice }) {
  const [state, action] = useActionState<AvailabilityFormState, FormData>(saveAvailability, { message: null, saved: false, errors: {} });
  const days = cleanDays(practice.availableDays);
  return (
    <form action={action} className="flex flex-col gap-5 px-5 pb-10" noValidate>
      {state.message ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      {state.saved ? (
        <Banner tone="tip" role="status">
          Saved. Patients now see your new times.
        </Banner>
      ) : null}
      <fieldset className="flex flex-col gap-2" aria-describedby={state.errors.days ? "days-error" : undefined}>
        <legend className="mb-2 text-[13px] font-bold text-ink">Days you take sessions</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_CODES.map((d) => (
            <label key={d} className="relative">
              <input type="checkbox" name="days" value={d} defaultChecked={days.includes(d)} className="peer sr-only" />
              <span
                className={chipClasses({
                  className:
                    "cursor-pointer peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
                })}
              >
                {d}
              </span>
            </label>
          ))}
        </div>
        {state.errors.days ? (
          <p id="days-error" className="text-xs font-semibold text-danger">
            {state.errors.days}
          </p>
        ) : null}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="From" type="time" name="start" defaultValue={practice.hoursStart?.slice(0, 5) ?? "09:00"} />
        <TextField label="Until" type="time" name="end" defaultValue={practice.hoursEnd?.slice(0, 5) ?? "17:00"} />
      </div>
      {state.errors.hours ? <p className="-mt-3 text-xs font-semibold text-danger">{state.errors.hours}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Session length" name="duration" defaultValue={String(practice.durationMins)}>
          {DURATIONS.map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </SelectField>
        <SelectField label="Book at least" name="notice" defaultValue={String(practice.noticeHours)}>
          {NOTICE_HOURS.map((h) => (
            <option key={h} value={h}>
              {h === 0 ? "Any time" : `${h} ${h === 1 ? "hour" : "hours"} ahead`}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        label="Fee per chat session"
        name="fee"
        inputMode="numeric"
        prefix="₦"
        defaultValue={practice.fee === null ? "" : String(Math.round(practice.fee))}
        error={state.errors.fee}
        hint="What the patient pays you. NutriChef's commission comes out of it."
      />
      <p className="text-xs text-muted">Bookings already made keep their time. To take a day off, untick it here; days off show grey in your calendar.</p>
      <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save availability</SubmitButton>
    </form>
  );
}
