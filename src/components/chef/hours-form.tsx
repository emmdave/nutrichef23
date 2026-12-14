"use client";

import { useActionState } from "react";
import { saveHours, type HoursFormState } from "@/lib/chef/actions";
import { DAYS, DAY_NAMES } from "@/lib/chef/core";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { chipClasses } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

/** Opening days and hours (Account → Opening hours). */
export function HoursForm({ days, opensAt, closesAt }: { days: string[]; opensAt: string | null; closesAt: string | null }) {
  const [state, action] = useActionState<HoursFormState, FormData>(saveHours, { message: null, saved: false });
  return (
    <form action={action} className="flex flex-col gap-5 px-5 pb-10">
      {state.message ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-bold text-ink">Days you cook</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d) => (
            <label key={d} className="relative">
              <input type="checkbox" name="days" value={d} defaultChecked={days.includes(d)} className="peer sr-only" />
              <span
                className={chipClasses({
                  className:
                    "cursor-pointer peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2",
                })}
              >
                {DAY_NAMES[d]}
              </span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">Turn every day off to clear your hours.</p>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Opens" type="time" name="opens_at" defaultValue={opensAt?.slice(0, 5) ?? "10:00"} />
        <TextField label="Closes" type="time" name="closes_at" defaultValue={closesAt?.slice(0, 5) ?? "20:00"} />
      </div>
      <p className="text-xs text-muted">These are your usual hours. You still switch the kitchen on and off from Today.</p>
      <SubmitButton className={buttonClasses({ size: "xl", block: true })}>Save hours</SubmitButton>
    </form>
  );
}
