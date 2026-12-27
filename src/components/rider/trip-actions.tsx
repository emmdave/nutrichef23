"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmPickup } from "@/lib/rider/actions";
import type { TripPhase } from "@/lib/rider/core";
import { verifyDeliveryCode } from "@/lib/tracking/actions";
import { isDeliveryCode } from "@/lib/tracking/core";
import { Button } from "@/components/ui/button";
import { CodeInput } from "@/components/ui/code-input";

/**
 * The one thing to do next on a trip: confirm pickup at the kitchen, then enter the customer's
 * 4-digit code to finish. The server checks the code; the rider only ever hears right or wrong.
 */
export function TripActions({ requestId, orderId, orderNumber, phase }: { requestId: string; orderId: string; orderNumber: string; phase: TripPhase }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ text: string; locked: boolean } | null>(null);

  if (phase === "to_kitchen") {
    return (
      <div className="mt-auto flex flex-col gap-2 pt-2">
        <p className="text-[13px] text-muted">At the kitchen, check the order number on the bag, then confirm.</p>
        {message ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {message.text}
          </p>
        ) : null}
        <Button
          size="xl"
          block
          loading={pending}
          onClick={() =>
            start(async () => {
              setMessage(null);
              const result = await confirmPickup(requestId);
              if (!result.ok) setMessage({ text: result.message, locked: false });
            })
          }
        >
          I&apos;ve picked up the food
        </Button>
      </div>
    );
  }

  const locked = message?.locked ?? false;
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isDeliveryCode(code) || locked) return;
    start(async () => {
      setMessage(null);
      const outcome = await verifyDeliveryCode(orderId, code);
      if (outcome.ok) {
        router.push(`/rider/earnings?delivered=${encodeURIComponent(orderNumber)}`);
        return;
      }
      setMessage({ text: outcome.message, locked: outcome.result === "locked" });
      if (outcome.result === "wrong_code") setCode("");
    });
  }

  return (
    <form onSubmit={submit} className="mt-1 flex flex-1 flex-col gap-3">
      <div>
        <h2 className="text-[15px] font-extrabold text-ink" id="code-heading">
          Enter the customer&apos;s 4-digit code
        </h2>
        <p className="mt-0.5 text-xs text-muted">The customer sees this code in their app. It confirms the food reached the right person.</p>
      </div>
      <CodeInput length={4} value={code} onChange={setCode} label="Delivery code" invalid={Boolean(message) && !pending} disabled={pending || locked} />
      {message ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          {message.text}
        </p>
      ) : null}
      <Button type="submit" size="xl" block className="mt-auto" loading={pending} disabled={!isDeliveryCode(code) || locked}>
        Confirm delivery
      </Button>
    </form>
  );
}
