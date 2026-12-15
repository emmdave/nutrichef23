"use client";

import { useState, useTransition } from "react";
import { MessageSquare } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { cancelAppointment } from "@/lib/consultations/actions";
import { canCancel, formatWhen, statusBadge } from "@/lib/consultations/core";
import type { AppointmentSummary } from "@/lib/consultations/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { TopBar } from "@/components/ui/top-bar";
import { HealthShareCard } from "./health-share-card";

/** One consultation for its patient: when, with whom, status, receipt, chat, and cancel. */
export function AppointmentView({ appointment: a, chatId = null, sharingHealth = false }: { appointment: AppointmentSummary; chatId?: string | null; sharingHealth?: boolean }) {
  const [now] = useState(() => new Date());
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, startCancel] = useTransition();

  const when = new Date(a.scheduledAt);
  const badge = statusBadge(a.status, when, now);
  const live = a.status === "booked" || a.status === "confirmed" || a.status === "in_progress";
  const cancellable = canCancel(a.status, when, now);

  function cancel() {
    setError(null);
    startCancel(async () => {
      const result = await cancelAppointment(a.id);
      if (!result.ok) setError(result.message);
      setConfirming(false);
    });
  }

  return (
    <main className="flex flex-1 flex-col pb-10">
      <TopBar title="Consultation" subtitle={a.reference} backHref="/appointments" />
      <div className="flex flex-col gap-4 px-5">
        <Card padding="lg" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Avatar name={a.dietitianName} size="lg" tone="mint" shape="rounded" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[17px] font-extrabold text-ink">{a.dietitianName}</h2>
              <p className="text-[13px] text-muted">
                Chat · {a.durationMins} min
              </p>
            </div>
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
          <p className="rounded-input bg-background px-3 py-2.5 text-[15px] font-extrabold text-ink">{formatWhen(when, now)}</p>
          {chatId ? (
            <ButtonLink href={`/messages/${chatId}`} block icon={<MessageSquare className="size-4" aria-hidden />}>
              Open chat
            </ButtonLink>
          ) : null}
        </Card>

        {a.status !== "pending_payment" && a.status !== "cancelled" ? <HealthShareCard dietitianUserId={a.dietitianUserId} dietitianName={a.dietitianName} sharing={sharingHealth} /> : null}

        {a.isTest ? (
          <Banner tone="info" title="Test booking.">
            Payments aren&apos;t connected yet, so no money was taken for this consultation.
          </Banner>
        ) : null}
        {a.status === "cancelled" ? (
          <Banner tone="attention">
            {a.cancellationReason ?? "This consultation was cancelled."}
            {a.refundStatus === "pending" ? " Your refund is on its way." : ""}
          </Banner>
        ) : null}

        <section className="flex flex-col gap-2">
          <SectionLabel>Receipt</SectionLabel>
          <Card padding="md">
            <dl className="flex flex-col gap-2 text-sm">
              <Line label="Consultation" value={formatNaira(a.fee)} />
              {a.serviceFee > 0 ? <Line label="Service fee" value={formatNaira(a.serviceFee)} /> : null}
              <div className="mt-1 flex justify-between border-t border-divider pt-2 font-extrabold text-ink">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatNaira(a.total)}</dd>
              </div>
              <p className="text-xs text-muted">{a.isTest ? "Test booking · not paid" : a.paid ? "Paid" : "Not paid"}</p>
            </dl>
          </Card>
        </section>

        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}

        {cancellable ? (
          confirming ? (
            <Card padding="lg" tone="attention" className="flex flex-col gap-3">
              <p className="text-sm font-bold text-ink">Cancel this consultation with {a.dietitianName}?</p>
              <p className="text-[13px] text-muted">{a.paid ? "We'll refund your payment." : "Your time will be freed for someone else."}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setConfirming(false)} disabled={cancelling}>
                  Keep it
                </Button>
                <Button variant="danger" onClick={cancel} loading={cancelling}>
                  Cancel consultation
                </Button>
              </div>
            </Card>
          ) : (
            <Button variant="danger" block onClick={() => setConfirming(true)}>
              Cancel consultation
            </Button>
          )
        ) : live ? (
          <p className="px-1 text-center text-xs text-muted">Less than 2 hours to go. To change it, message your dietitian.</p>
        ) : null}
      </div>
    </main>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted">
      <dt>{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}
