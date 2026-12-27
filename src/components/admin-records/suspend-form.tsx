"use client";

import { useActionState, useState } from "react";
import { setCustomerSuspended, type SuspendFormState } from "@/lib/admin-records/actions";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const INITIAL: SuspendFormState = { message: null, ok: false };

/** Suspend (asks for a reason first) or restore a customer. */
export function SuspendForm({ customerId, name, suspended }: { customerId: string; name: string; suspended: boolean }) {
  const [state, action] = useActionState(setCustomerSuspended, INITIAL);
  const [open, setOpen] = useState(false);

  if (suspended) {
    return (
      <form action={action} className="flex flex-col gap-2">
        <input type="hidden" name="customerId" value={customerId} />
        <input type="hidden" name="suspend" value="false" />
        <SubmitButton className={buttonClasses({ variant: "secondary", size: "md", block: true })}>Restore account</SubmitButton>
        {state.message ? (
          <Banner tone={state.ok ? "info" : "danger"} role={state.ok ? "status" : "alert"}>
            {state.message}
          </Banner>
        ) : null}
      </form>
    );
  }

  if (!open) {
    return (
      <>
        <Button variant="danger" size="md" onClick={() => setOpen(true)}>
          Suspend
        </Button>
        {state.message ? (
          <Banner tone={state.ok ? "info" : "danger"} role={state.ok ? "status" : "alert"} className="basis-full">
            {state.message}
          </Banner>
        ) : null}
      </>
    );
  }

  return (
    <form action={action} className="flex basis-full flex-col gap-2.5 rounded-card border border-danger/20 bg-danger-soft/40 p-3">
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="suspend" value="true" />
      <TextField
        label={`Why suspend ${name}?`}
        hint="They can't order or book until restored. Saved in the audit log."
        name="reason"
        required
        maxLength={300}
        autoFocus
        placeholder="e.g. Repeated chargebacks on delivered orders"
      />
      {state.message && !state.ok ? (
        <Banner tone="danger" role="alert">
          {state.message}
        </Banner>
      ) : null}
      <div className="flex gap-2">
        <SubmitButton className={buttonClasses({ variant: "danger", size: "md" })}>Suspend customer</SubmitButton>
        <Button variant="secondary" size="md" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
