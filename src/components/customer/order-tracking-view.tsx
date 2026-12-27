import { ChevronDown, ChevronLeft, KeyRound, Phone, ShieldAlert } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { formatScheduled } from "@/lib/checkout/core";
import {
  VEHICLE_LABEL,
  headline,
  isActive,
  isOnTheWay,
  mapsDirectionsUrl,
  showsDeliveryCode,
  showsRider,
  statusBadge,
  trackingSteps,
} from "@/lib/tracking/core";
import type { OrderTracking } from "@/lib/tracking/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink, IconLink, iconButtonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Timeline } from "@/components/ui/timeline";
import { TrackingMap } from "./tracking-map";
import { LiveRefresh } from "./live-refresh";

/**
 * Order tracking (canvas: "Order tracking"): the route map, where the order is, the 4-digit
 * delivery code, the rider and the receipt. Server-rendered; while the order is moving it
 * re-reads itself every 20 seconds (live = false turns that off for the design preview).
 */
export function OrderTrackingView({ order, live = true, now = new Date() }: { order: OrderTracking; live?: boolean; now?: Date }) {
  const { status } = order;
  const badge = statusBadge(status);
  const steps = trackingSteps(status, { kitchen: order.kitchenName, area: order.delivery.area });
  const rider = showsRider(status) ? order.rider : null;
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const mapUrl =
    isOnTheWay(status) && order.rider?.position && order.delivery.destination
      ? mapsDirectionsUrl(order.rider.position, order.delivery.destination)
      : null;
  const scheduled = order.scheduledFor && new Date(order.scheduledFor) > now && isActive(status) ? new Date(order.scheduledFor) : null;

  return (
    <main className="flex flex-1 flex-col">
      {live && isActive(status) ? <LiveRefresh /> : null}

      <div className="relative h-[300px] shrink-0 overflow-hidden">
        <TrackingMap progress={order.progress} showRider={isOnTheWay(status)} />
        <div className="absolute top-4 left-5">
          <IconLink href="/orders" label="Your orders" tone="plain" className="shadow-sm">
            <ChevronLeft className="size-5" aria-hidden />
          </IconLink>
        </div>
        {mapUrl ? (
          <a
            href={mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute top-5 right-5 inline-flex h-8 items-center rounded-full bg-card px-3 text-xs font-bold text-ink shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Map view
          </a>
        ) : null}
      </div>

      <div className="relative -mt-6 flex flex-1 flex-col gap-4 rounded-t-[24px] bg-card px-5 pt-5 pb-10">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">Order #{order.orderNumber}</p>
            <h1 className="text-[22px] font-extrabold tracking-[-0.01em] text-ink">{headline(status, order.etaMins)}</h1>
            {scheduled ? <p className="text-sm text-muted">Scheduled for {formatScheduled(scheduled, now)}</p> : null}
          </div>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>

        {order.isTest ? <Badge tone="warning" className="self-start">Test order · no payment taken</Badge> : null}

        {status === "pending_payment" ? (
          <Banner tone="attention">We haven&apos;t received payment for this order yet, so the kitchen hasn&apos;t seen it.</Banner>
        ) : status === "cancelled" ? (
          <Banner tone="danger">This order was cancelled. If you paid, the refund goes back the way you paid.</Banner>
        ) : status === "refunded" ? (
          <Banner tone="info">This order was refunded to the way you paid.</Banner>
        ) : status === "disputed" ? (
          <Banner tone="info">Our support team is looking into this order and will message you.</Banner>
        ) : null}

        {steps.length ? <Timeline steps={steps} /> : null}

        {showsDeliveryCode(status) && order.code ? <DeliveryCode code={order.code} /> : null}

        {rider ? (
          <div className="flex items-center gap-3 rounded-card bg-neutral-soft p-3.5">
            <Avatar name={rider.name} tone="dark" size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{rider.name}</p>
              <p className="text-xs text-muted">Your rider{rider.vehicle ? ` · ${VEHICLE_LABEL[rider.vehicle]}` : ""}</p>
            </div>
            {rider.phone ? (
              <a href={`tel:${rider.phone}`} aria-label={`Call ${rider.name}`} title={`Call ${rider.name}`} className={iconButtonClasses()}>
                <Phone className="size-[18px]" aria-hidden />
              </a>
            ) : null}
          </div>
        ) : null}

        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
            <span className="font-semibold text-ink">
              {itemCount} {itemCount === 1 ? "item" : "items"} · {formatNaira(order.totals.total)}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-primary">
              <span className="group-open:hidden">View receipt</span>
              <span className="hidden group-open:inline">Hide receipt</span>
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </span>
          </summary>
          <Card className="mt-3 flex flex-col gap-2">
            <p className="text-sm font-bold">From {order.kitchenName}</p>
            <ul className="flex flex-col gap-1.5">
              {order.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 text-sm">
                  <span>
                    {i.quantity} × {i.name}
                  </span>
                  <span className="tabular-nums">{formatNaira(i.unitPrice * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex flex-col gap-1 border-t border-divider pt-2 text-[13px] text-muted">
              <Line label="Subtotal" value={order.totals.subtotal} />
              <Line label="Delivery" value={order.totals.delivery} />
              <Line label="Service fee" value={order.totals.service} />
              {order.totals.discount > 0 ? <Line label="Discount" value={-order.totals.discount} /> : null}
              <div className="flex justify-between pt-1 text-base font-extrabold text-ink">
                <span>Total</span>
                <span className="tabular-nums">{formatNaira(order.totals.total)}</span>
              </div>
            </div>
            <div className="mt-1 border-t border-divider pt-2 text-sm">
              <p className="font-bold">Delivering to</p>
              <p className="text-muted">{order.delivery.address}</p>
            </div>
          </Card>
        </details>

        {!isActive(status) ? (
          <ButtonLink href="/" variant="secondary" block>
            Back to home
          </ButtonLink>
        ) : null}
      </div>
    </main>
  );
}

function DeliveryCode({ code }: { code: { value: string; locked: boolean } }) {
  if (code.locked) {
    return (
      <Banner tone="danger" icon={<ShieldAlert />} title="Delivery code locked.">
        The wrong code was entered too many times. Contact support for a new code before you accept the food.
      </Banner>
    );
  }
  return (
    <section aria-labelledby="delivery-code" className="flex items-center gap-3.5 rounded-card border border-border p-3.5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-button bg-mint text-primary" aria-hidden>
        <KeyRound className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="delivery-code" className="text-xs font-bold tracking-[0.06em] text-muted uppercase">
          Delivery code
        </h2>
        <p className="mt-0.5 text-xs text-muted">Tell your rider only when the food is in your hands. We&apos;ll never ask for it.</p>
      </div>
      <p className="text-[26px] font-extrabold tracking-[0.18em] text-ink tabular-nums">
        <span aria-hidden>{code.value}</span>
        <span className="sr-only">{code.value.split("").join(" ")}</span>
      </p>
    </section>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className="tabular-nums">{formatNaira(value)}</span>
    </div>
  );
}
