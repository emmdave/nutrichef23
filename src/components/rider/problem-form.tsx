"use client";

import { useActionState, useState } from "react";
import { reportProblem, type ProblemFormState } from "@/lib/rider/actions";
import { problemsFor, type TripPhase } from "@/lib/rider/core";
import { Checkbox, ChoiceCard } from "@/components/ui/controls";
import { TextAreaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClasses } from "@/components/ui/button";

/** Report a problem on a trip. Before pickup the rider can also hand the delivery back. */
export function ProblemForm({ requestId, phase }: { requestId: string; phase: TripPhase }) {
  const [state, action] = useActionState<ProblemFormState, FormData>(reportProblem.bind(null, requestId), { message: null });
  const [kind, setKind] = useState<string | null>(null);
  const options = problemsFor(phase);
  const canHandBack = phase === "to_kitchen";

  return (
    <form action={action} className="flex flex-1 flex-col gap-4 px-5 pb-8">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-ink">What went wrong?</legend>
        {options.map((p) => (
          <ChoiceCard key={p.kind} name="kind" value={p.kind} label={p.label} required checked={kind === p.kind} onChange={() => setKind(p.kind)} />
        ))}
      </fieldset>
      <TextAreaField name="note" label="Anything support should know?" hint="Optional. Up to 500 characters." maxLength={500} rows={3} />
      {canHandBack ? (
        <Checkbox
          name="hand_back"
          label="I can't do this delivery"
          description="Hand it back so another rider gets it. Too many hand-backs are reviewed by support."
        />
      ) : (
        <p className="text-xs text-muted">You have the food, so keep it safe. Support will call you to sort it out.</p>
      )}
      {state.message ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          {state.message}
        </p>
      ) : null}
      <SubmitButton className={buttonClasses({ variant: "primary", size: "xl", block: true, className: "mt-auto" })}>Send to support</SubmitButton>
    </form>
  );
}
