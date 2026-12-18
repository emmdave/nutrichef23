"use client";

import { useEffect, useState, useTransition } from "react";
import { markReady, respondToOrder } from "@/lib/chef/actions";
import { DECLINE_REASONS, VENDOR_DECLINE_REASONS, formatCountdown } from "@/lib/chef/core";
import type { KitchenKind } from "@/lib/chef/core";
import { markVendorReady, respondToVendorOrder } from "@/lib/vendor/actions";
import { formatNaira } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

/** "Respond in 2:40", counting down each second; "Respond now" once the time is up. */
export function RespondTimer({ deadline }: { deadline: string | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const t = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, []);
  if (!deadline) return null;
  const left = now === null ? null : new Date(deadline).getTime() - now;
  if (left !== null && left <= 0) return <Badge tone="danger">Respond now</Badge>;
  return (
    <Badge tone="attention">
      <span aria-live="off">Respond in {left === null ? "…" : formatCountdown(left)}</span>
    </Badge>
  );
}

/** Decline / Accept · ₦10,100 under a new order. Decline asks for a short reason first. */
export function NewOrderActions({ orderId, amount, kind = "chef" }: { orderId: string; amount: number; kind?: KitchenKind }) {
  const [pending, start] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (accept: boolean) =>
    start(async () => {
      setError(null);
      const respond = kind === "chef" ? respondToOrder : respondToVendorOrder;
      const result = await respond(orderId, accept, accept ? undefined : (reason ?? undefined));
      if (!result.ok) setError(result.message);
    });

  return (
    <div className="flex flex-col gap-2.5">
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      {declining ? (
        <div className="flex flex-col gap-2.5">
          <p id={`why-${orderId}`} className="text-[13px] font-bold text-ink">
            Why can&apos;t you take it?
          </p>
          <div role="group" aria-labelledby={`why-${orderId}`} className="flex flex-wrap gap-2">
            {(kind === "chef" ? DECLINE_REASONS : VENDOR_DECLINE_REASONS).map((r) => (
              <Chip key={r} size="sm" selected={reason === r} onClick={() => setReason(reason === r ? null : r)}>
                {r}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" size="lg" onClick={() => setDeclining(false)} disabled={pending}>
              Keep order
            </Button>
            <Button variant="danger" size="lg" loading={pending} onClick={() => run(false)}>
              Decline order
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_1.2fr] gap-2.5">
          <Button variant="secondary" size="lg" onClick={() => setDeclining(true)} disabled={pending}>
            Decline
          </Button>
          <Button size="lg" loading={pending} onClick={() => run(true)}>
            Accept · {formatNaira(amount)}
          </Button>
        </div>
      )}
    </div>
  );
}

/** "Mark as ready for pickup". */
export function MarkReadyButton({
  orderId,
  emphasis,
  kind = "chef",
  label = "Mark as ready for pickup",
  compact = false,
}: {
  orderId: string;
  emphasis: boolean;
  kind?: KitchenKind;
  label?: string;
  /** A small button beside the order (vendor Today queue) rather than full width. */
  compact?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={compact ? "flex shrink-0 flex-col items-end gap-1" : "flex flex-col gap-2"}>
      {error && !compact ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      <Button
        variant={emphasis ? "primary" : "secondary"}
        size={compact ? "md" : "lg"}
        block={!compact}
        loading={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await (kind === "chef" ? markReady : markVendorReady)(orderId);
            if (!result.ok) setError(result.message);
          })
        }
      >
        {label}
      </Button>
      {error && compact ? (
        <p role="alert" className="max-w-40 text-right text-[11px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
