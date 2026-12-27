"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { respondToOffer } from "@/lib/rider/actions";
import { formatKm, formatSeconds, jobSummary, offerSecondsLeft } from "@/lib/rider/core";
import type { RiderOffer } from "@/lib/rider/server";
import type { VehicleType } from "@/lib/tracking/core";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { TrackingMap } from "@/components/customer/tracking-map";

/**
 * New delivery offer (canvas: Rider · New delivery offer). Covers the whole screen over the map with
 * the rider's pay, the countdown and the two stops. Only this rider can take it until time runs out.
 */
export function OfferSheet({ offer, vehicle, now: serverNow }: { offer: RiderOffer; vehicle: VehicleType; now: Date }) {
  const router = useRouter();
  const expiresAt = new Date(offer.expiresAt);
  const total = offer.offeredAt ? Math.max(1, offerSecondsLeft(expiresAt, new Date(offer.offeredAt))) : 25;
  const [now, setNow] = useState(serverNow);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const left = offerSecondsLeft(expiresAt, now);

  useEffect(() => {
    // Buzz the phone if the rider has touched the app this session (browsers block it otherwise).
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200]);
    const timer = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(timer);
  }, []);

  // Time's up: the server passes it on at the next refresh.
  useEffect(() => {
    if (left > 0) return;
    const t = window.setTimeout(() => router.refresh(), 1500);
    return () => window.clearTimeout(t);
  }, [left, router]);

  function respond(yes: boolean) {
    start(async () => {
      setError(null);
      const result = await respondToOffer(offer.id, yes);
      if (!result.ok) setError(result.message);
    });
  }

  const summary = jobSummary(offer.pickupKm, offer.tripKm, vehicle);
  const ring = 2 * Math.PI * 30;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="offer-title" className="fixed inset-0 z-30 flex flex-col bg-ink">
      <div className="relative min-h-0 flex-1 opacity-60" aria-hidden>
        <TrackingMap progress={0} showRider={false} className="absolute inset-0" />
      </div>
      <section className="mx-auto w-full max-w-md rounded-t-[28px] bg-card px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold tracking-[0.08em] text-orange uppercase">
              New {offer.isFruitAndBlend ? "Fruit & Blend " : ""}delivery
            </p>
            <h2 id="offer-title" className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums text-ink">
              {formatNaira(offer.fee)}
            </h2>
            {summary ? <p className="text-sm text-muted">{summary}</p> : null}
          </div>
          <div className="relative size-[76px] shrink-0" role="timer" aria-label={`${left} seconds left to accept`}>
            <svg viewBox="0 0 76 76" className="size-full -rotate-90" aria-hidden>
              <circle cx="38" cy="38" r="30" fill="none" strokeWidth="6" className="stroke-orange-soft" />
              <circle
                cx="38"
                cy="38"
                r="30"
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                className="stroke-orange transition-[stroke-dashoffset] duration-200"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - Math.min(1, left / total))}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[17px] font-extrabold tabular-nums text-orange">{formatSeconds(left)}</span>
          </div>
        </div>

        <ol className="mt-5 flex flex-col gap-0 rounded-card bg-background p-4">
          <Stop letter="A" tone="dark" label={`Pick up${offer.pickupKm != null ? ` · ${formatKm(offer.pickupKm)} away` : ""}`} title={offer.pickupName} detail={offer.pickupArea} />
          <li aria-hidden className="ml-[15px] h-5 w-px border-l border-dashed border-field-border" />
          <Stop
            letter="B"
            tone="orange"
            label={`Drop off${offer.tripKm != null ? ` · ${formatKm(offer.tripKm)} after pickup` : ""}`}
            title={offer.dropArea ?? "Customer"}
            detail={offer.isFruitAndBlend ? "Fruit & Blend order" : "Food order"}
          />
        </ol>

        {error ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-danger">
            {error}
          </p>
        ) : null}
        <div className="mt-5 grid grid-cols-[1fr_1.6fr] gap-3">
          <Button variant="secondary" size="xl" onClick={() => respond(false)} disabled={pending}>
            Decline
          </Button>
          <Button autoFocus size="xl" onClick={() => respond(true)} loading={pending} disabled={left === 0}>
            Accept delivery
          </Button>
        </div>
      </section>
    </div>
  );
}

function Stop({ letter, tone, label, title, detail }: { letter: string; tone: "dark" | "orange"; label: string; title: string; detail: string | null }) {
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-[10px] text-xs font-extrabold text-white", tone === "dark" ? "bg-primary" : "bg-orange")}
      >
        {letter}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted">{label}</span>
        <span className="block truncate text-[15px] font-extrabold text-ink">{title}</span>
        {detail ? <span className="block truncate text-[13px] text-muted">{detail}</span> : null}
      </span>
    </li>
  );
}
