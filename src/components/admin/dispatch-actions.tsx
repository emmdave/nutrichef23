"use client";

import { useState, useTransition } from "react";
import { assignRider, cancelOrder, resolveProblem } from "@/lib/admin/actions";
import { CANCEL_REASONS } from "@/lib/admin/core";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { TextAreaField } from "@/components/ui/field";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) setError(result.message ?? "Something went wrong. Please try again.");
    });
  return { pending, error, run };
}

/** "Assign" next to a rider in the dispatch panel. */
export function AssignRiderButton({ requestId, riderId, riderName }: { requestId: string; riderId: string; riderName: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" loading={pending} onClick={() => run(() => assignRider(requestId, riderId))}>
        Assign<span className="sr-only"> {riderName}</span>
      </Button>
      {error ? (
        <p role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "Mark handled" on a rider's problem report. */
export function ResolveProblemButton({ problemId }: { problemId: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => resolveProblem(problemId))}>
        Mark handled
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * "Cancel & refund": opens a short form for the reason (the customer and kitchen see it), then
 * cancels. A paid order is marked for refund; test orders have nothing to refund.
 */
export function CancelOrderForm({ orderId, orderNumber, paid }: { orderId: string; orderNumber: string; paid: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAction();
  const label = paid ? "Cancel & refund" : "Cancel order";

  if (!open) {
    return (
      <Button variant="danger" size="md" block onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form
      className="flex flex-col gap-2.5 rounded-card border border-border p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => cancelOrder(orderId, reason));
      }}
    >
      <p className="text-[13px] font-bold text-ink">
        Cancel order #{orderNumber}? {paid ? "The customer's payment will be marked for refund." : "No payment was taken."}
      </p>
      <div role="group" aria-label="Common reasons" className="flex flex-wrap gap-2">
        {CANCEL_REASONS.map((r) => (
          <Chip key={r} size="sm" selected={reason === r} onClick={() => setReason(r)}>
            {r}
          </Chip>
        ))}
      </div>
      <TextAreaField
        label="Reason (the customer and kitchen see this)"
        rows={2}
        maxLength={200}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        required
        minLength={3}
      />
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      <div className="flex gap-2.5">
        <Button type="button" variant="secondary" size="md" className="flex-1" onClick={() => setOpen(false)} disabled={pending}>
          Keep order
        </Button>
        <Button type="submit" variant="danger" size="md" className="flex-1" loading={pending} disabled={reason.trim().length < 3}>
          {label}
        </Button>
      </div>
    </form>
  );
}
