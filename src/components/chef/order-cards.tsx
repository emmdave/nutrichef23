import { Bike, Clock, CalendarClock } from "lucide-react";
import type { KitchenKind } from "@/lib/chef/core";
import { clockTime, firstName, kitchenBadge, minutesLeft, orderLabel, prepProgress, respondBy } from "@/lib/chef/core";
import type { KitchenOrder } from "@/lib/chef/server";
import { formatScheduled } from "@/lib/checkout/core";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { MarkReadyButton, NewOrderActions, RespondTimer } from "./order-actions";

function Items({ order, prices }: { order: KitchenOrder; prices: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {order.items.map((i) => (
        <li key={i.id} className="flex items-baseline gap-2 text-[14px] text-ink">
          <span className="min-w-0 flex-1">
            <strong className="font-extrabold">{i.quantity}×</strong> {i.name}
            {i.detail ? <span className="block text-xs text-muted">Custom: {i.detail}</span> : null}
          </span>
          {prices ? <span className="shrink-0 font-bold tabular-nums">{formatNaira(i.unitPrice * i.quantity)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function Note({ note }: { note: string | null }) {
  if (!note) return null;
  return <p className="rounded-input bg-background px-3 py-2 text-[13px] text-muted">Note: &ldquo;{note}&rdquo;</p>;
}

function Scheduled({ order, now }: { order: KitchenOrder; now: Date }) {
  if (!order.scheduledFor) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs font-bold text-attention-ink">
      <CalendarClock className="size-3.5" aria-hidden />
      Scheduled for {formatScheduled(new Date(order.scheduledFor), now)}
    </p>
  );
}

/** A new order waiting for the kitchen: orange outline, items with prices, Decline / Accept. */
export function NewOrderCard({ order, responseMins, now, kind = "chef" }: { order: KitchenOrder; responseMins: number; now: Date; kind?: KitchenKind }) {
  const deadline = respondBy(order.notifiedAt ? new Date(order.notifiedAt) : null, responseMins);
  return (
    <Card as="article" tone="attention" padding="lg" aria-label={`New order ${order.orderNumber}`} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted">
          {orderLabel(order.orderNumber)} · {firstName(order.customerFirstName)}
        </h3>
        <RespondTimer deadline={deadline?.toISOString() ?? null} />
      </div>
      {order.distanceKm !== null || order.isTest ? (
        <p className="-mt-2 text-xs text-muted">
          {[order.distanceKm !== null ? `${order.distanceKm.toFixed(1)} km away` : null, order.isTest ? "Test order · no payment taken" : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
      <Scheduled order={order} now={now} />
      <Items order={order} prices />
      <Note note={order.note} />
      <NewOrderActions orderId={order.id} amount={order.subtotal} kind={kind} />
    </Card>
  );
}

/** An order being cooked: time left, prep bar, "Mark as ready for pickup". */
export function PreparingCard({ order, now, emphasis, kind = "chef" }: { order: KitchenOrder; now: Date; emphasis: boolean; kind?: KitchenKind }) {
  const readyBy = order.readyBy ? new Date(order.readyBy) : null;
  const badge = kitchenBadge(order.status, { minutes: minutesLeft(readyBy, now) });
  const progress = prepProgress(order.acceptedAt ? new Date(order.acceptedAt) : null, readyBy, now);
  return (
    <Card as="article" padding="lg" aria-label={`Order ${order.orderNumber}`} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-lg font-extrabold text-ink">{orderLabel(order.orderNumber)}</h3>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      {order.isTest ? <p className="-mt-2 text-xs font-semibold text-muted">Test order · no payment taken</p> : null}
      <Scheduled order={order} now={now} />
      <Items order={order} prices={false} />
      <Note note={order.note} />
      <ProgressBar value={Math.round(progress * 100)} label={`Prep time used for ${order.orderNumber}`} tone="primary" />
      {readyBy ? <p className="-mt-1 text-xs text-muted">Ready by {clockTime(readyBy)}</p> : null}
      <MarkReadyButton orderId={order.id} emphasis={emphasis} kind={kind} />
    </Card>
  );
}

/** Ready and waiting for the rider. */
export function ReadyCard({ order }: { order: KitchenOrder }) {
  const badge = kitchenBadge(order.status, { riderName: order.riderName });
  return (
    <Card as="article" padding="lg" aria-label={`Order ${order.orderNumber}`} className="flex flex-col gap-2.5 bg-[#fbfaf7]">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-lg font-extrabold text-ink">{orderLabel(order.orderNumber)}</h3>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      <p className="flex items-center gap-2 text-[13px] text-muted">
        <Bike className="size-4 shrink-0 text-primary" aria-hidden />
        {order.status === "rider_assigned" && order.riderName
          ? `${order.riderName} is coming to collect it`
          : "We're finding a rider to collect it"}
      </p>
      <p className="text-xs text-muted">{order.items.reduce((n, i) => n + i.quantity, 0)} items · hand over in a sealed pack</p>
    </Card>
  );
}

/** A finished order in the Done tab. */
export function DoneRow({ order, now }: { order: KitchenOrder; now: Date }) {
  const badge = kitchenBadge(order.status);
  return (
    <li className="flex items-center gap-3 px-3.5 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">
          {orderLabel(order.orderNumber)} · {formatNaira(order.subtotal)}
          {order.isTest ? <span className="font-semibold text-muted"> · Test</span> : null}
        </span>
        <span className="block truncate text-xs text-muted">
          {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
        </span>
        <span className="block text-xs text-muted">
          {formatScheduled(new Date(order.updatedAt), now)}
          {order.status === "cancelled" && order.declineReason ? ` · ${order.declineReason}` : ""}
        </span>
      </span>
      <Badge tone={badge.tone}>{badge.label}</Badge>
    </li>
  );
}

/** "In the kitchen" row on Today: #NC-1042 · Preparing, 2 items · ready by 4:55 PM. */
export function KitchenRowContent({ order, now }: { order: KitchenOrder; now: Date }) {
  const count = order.items.reduce((n, i) => n + i.quantity, 0);
  const readyBy = order.readyBy ? new Date(order.readyBy) : null;
  const late = readyBy !== null && readyBy < now && (order.status === "preparing" || order.status === "accepted");
  const state = order.status === "preparing" || order.status === "accepted" ? "Preparing" : order.status === "rider_assigned" ? "Rider coming" : "Ready";
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "flex size-[42px] shrink-0 items-center justify-center rounded-[12px]",
          state === "Preparing" ? (late ? "bg-danger-soft text-danger-ink" : "bg-warning-soft text-warning-ink") : "bg-success-soft text-success-ink",
        )}
      >
        {state === "Preparing" ? <Clock className="size-5" /> : <Bike className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-ink">
          {orderLabel(order.orderNumber)} · {state}
        </span>
        <span className="block truncate text-xs text-muted">
          {count} {count === 1 ? "item" : "items"}
          {state === "Preparing" && readyBy ? ` · ${late ? "was due" : "ready by"} ${clockTime(readyBy)}` : ""}
        </span>
      </span>
    </>
  );
}
