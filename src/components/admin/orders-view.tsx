import Link from "next/link";
import { Phone, ReceiptText } from "lucide-react";
import { adminStatusBadge, canCancel, clockLabel, ORDER_TABS, waitingLabel, type OrderTab, type RiderOption } from "@/lib/admin/core";
import type { AdminOrderRow, DispatchDetail } from "@/lib/admin/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { formatKm, PROBLEMS, telHref } from "@/lib/rider/core";
import { statusBadge } from "@/lib/tracking/core";
import { Avatar } from "@/components/ui/avatar";
import { Badge, Tag } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipLink } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/field";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import { AdminHeader } from "./admin-header";
import { AssignRiderButton, CancelOrderForm, ResolveProblemButton } from "./dispatch-actions";

export type OrdersData = {
  tab: OrderTab;
  search: string;
  counts: { live: number; attention: number };
  orders: AdminOrderRow[];
  attentionIds: string[];
  selected: DispatchDetail | null;
  riders: RiderOption[] | null;
  /** Operations (and super admins) act; support only looks and calls. */
  canAct: boolean;
  now: Date;
};

function hrefFor(tab: OrderTab, search: string, order?: string) {
  const p = new URLSearchParams();
  if (tab !== "live") p.set("tab", tab);
  if (search) p.set("q", search);
  if (order) p.set("order", order);
  const qs = p.toString();
  return qs ? `/admin/orders?${qs}` : "/admin/orders";
}

/** Admin · Orders & dispatch: tabbed order table on the left, the selected order's dispatch panel on the right. */
export function OrdersView({ tab, search, counts, orders, attentionIds, selected, riders, canAct, now }: OrdersData) {
  const attention = new Set(attentionIds);
  return (
    <main>
      <AdminHeader
        title="Orders & dispatch"
        subtitle="Live view · refreshes automatically"
        actions={
          <form action="/admin/orders" role="search" className="w-full sm:w-80">
            {tab !== "live" ? <input type="hidden" name="tab" value={tab} /> : null}
            <SearchField label="Search orders" name="q" defaultValue={search} placeholder="Search order, customer or kitchen" className="min-h-11" />
          </form>
        }
      />

      <div role="group" aria-label="Order lists" className="mb-4 flex flex-wrap gap-2">
        {ORDER_TABS.map((t) => {
          const count = t.value === "live" ? counts.live : t.value === "attention" ? counts.attention : null;
          const urgent = t.value === "attention" && counts.attention > 0 && tab !== "attention";
          return (
            <ChipLink
              key={t.value}
              href={hrefFor(t.value, search)}
              selected={tab === t.value}
              selectedTone="dark"
              className={urgent ? "border-orange/40 bg-orange-soft text-attention-ink hover:bg-orange-soft" : undefined}
            >
              {t.label}
              {count !== null ? ` · ${count}` : ""}
            </ChipLink>
          );
        })}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card padding="none" className="overflow-hidden">
          {orders.length ? (
            <DataTable label="Orders">
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Kitchen</Th>
                  <Th>Customer area</Th>
                  <Th>Status</Th>
                  <Th>Rider</Th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const badge = adminStatusBadge(o, now);
                  const isSelected = selected?.id === o.id;
                  return (
                    <Tr key={o.id} highlight={isSelected ? "selected" : attention.has(o.id) ? "attention" : undefined}>
                      <Td>
                        <Link
                          href={hrefFor(tab, search, o.id)}
                          aria-current={isSelected ? "true" : undefined}
                          scroll={false}
                          className="rounded-sm font-bold text-ink outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          #{o.orderNumber}
                        </Link>
                        {o.isTest ? (
                          <Tag tone="neutral" className="ml-2">
                            Test
                          </Tag>
                        ) : null}
                      </Td>
                      <Td className="whitespace-normal">{o.kitchen}</Td>
                      <Td>{o.area ?? "—"}</Td>
                      <Td>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        {o.scheduledFor && tab === "scheduled" ? <span className="ml-2 text-xs text-muted">for {clockLabel(o.scheduledFor, now)}</span> : null}
                      </Td>
                      <Td className="whitespace-normal">{o.rider ?? "—"}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </DataTable>
          ) : (
            <div className="p-4">
              <EmptyState Icon={ReceiptText} title={search ? "No orders match your search" : "No orders here"}>
                {search
                  ? "Try the order number (e.g. NC-1051), the kitchen's name or the customer's name."
                  : tab === "attention"
                    ? "Nothing needs a person right now."
                    : "Orders show here as customers place them."}
              </EmptyState>
            </div>
          )}
        </Card>

        {selected ? <DispatchPanel order={selected} riders={riders} canAct={canAct} attention={attention.has(selected.id)} now={now} /> : null}
      </div>
    </main>
  );
}

function DispatchPanel({
  order,
  riders,
  canAct,
  attention,
  now,
}: {
  order: DispatchDetail;
  riders: RiderOption[] | null;
  canAct: boolean;
  attention: boolean;
  now: Date;
}) {
  const d = order.delivery;
  const finding = d?.status === "finding_rider";
  const kitchenWaiting = order.status === "paid" || order.status === "awaiting_chef";
  const title = finding
    ? d.offersSent > 0
      ? "No rider accepted"
      : "Finding a rider"
    : kitchenWaiting
      ? "Kitchen hasn't accepted"
      : statusBadge(order.status).label;
  const openProblems = order.problems.filter((p) => !p.resolvedAt);
  const customerTel = telHref(order.recipientPhone);
  const kitchenTel = telHref(order.kitchenPhone);
  const riderTel = telHref(d?.riderPhone);

  return (
    <Card as="section" padding="lg" aria-labelledby="dispatch-title" className="flex flex-col gap-4 xl:sticky xl:top-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("text-xs font-bold tracking-[0.06em] uppercase", attention ? "text-danger" : "text-muted")}>Dispatch · #{order.orderNumber}</p>
          <h2 id="dispatch-title" className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-ink">
            {title}
          </h2>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {d && (finding || d.offersSent > 0) ? <Badge tone="neutral">{d.offersSent} {d.offersSent === 1 ? "offer" : "offers"} sent</Badge> : null}
          {order.isTest ? <Tag tone="neutral">Test order</Tag> : null}
        </div>
      </div>

      <p className="text-[13px] leading-relaxed text-muted">
        {finding ? (
          <>
            Food is ready at {order.kitchen}
            {order.pickupAddress ? `, ${order.pickupAddress}` : ""}. Waiting for a rider {waitingLabel(d.createdAt, now)}.
            {d.noRiderNotifiedAt ? ` The customer was told at ${clockLabel(d.noRiderNotifiedAt, now)}.` : ""}
          </>
        ) : kitchenWaiting ? (
          <>Sent to {order.kitchen} at {clockLabel(order.createdAt, now)}. Call the kitchen, or cancel so the customer isn&apos;t left waiting.</>
        ) : order.status === "cancelled" || order.status === "refunded" ? (
          <>
            Cancelled{order.cancelReason ? `: ${order.cancelReason}` : order.declineReason ? ` by the kitchen: ${order.declineReason}` : ""}.{" "}
            {order.refundStatus === "pending" ? "Refund due to the customer." : order.refundStatus === "full" ? "Refunded." : order.isTest ? "Test order, nothing to refund." : ""}
          </>
        ) : (
          <>
            {order.kitchen} → {order.area ?? "customer"}. Placed {clockLabel(order.createdAt, now)}
            {d?.rider ? `, rider ${d.rider}` : ""}.
          </>
        )}
      </p>

      {order.items.length ? (
        <ul className="flex flex-col gap-0.5 text-[13px] text-ink">
          {order.items.map((i, n) => (
            <li key={n}>
              {i.quantity} × {i.name}
            </li>
          ))}
          <li className="mt-1 font-bold tabular-nums">Total {formatNaira(order.total)}</li>
        </ul>
      ) : null}

      {openProblems.length ? (
        <div className="flex flex-col gap-2">
          {openProblems.map((p) => (
            <Banner
              key={p.id}
              tone="attention"
              title={`${PROBLEMS.find((x) => x.kind === p.kind)?.label ?? "Problem"}${p.handedBack ? " · handed back" : ""}.`}
              action={canAct ? <ResolveProblemButton problemId={p.id} /> : undefined}
            >
              {p.note ? `"${p.note}" ` : ""}Reported {clockLabel(p.at, now)}.
            </Banner>
          ))}
        </div>
      ) : null}

      {finding && riders ? (
        <section aria-labelledby="riders-title">
          <h3 id="riders-title" className="border-b border-border pb-2 text-[13px] font-bold text-ink">
            Nearest riders online
          </h3>
          {riders.length ? (
            <ul>
              {riders.map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-b border-divider py-3 last:border-b-0">
                  <Avatar name={r.name} size="md" tone="dark" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{r.name}</p>
                    <p className="text-xs text-muted">
                      {r.km !== null ? `${formatKm(r.km)} · ` : "Distance unknown · "}
                      {r.onTrip ? "on a trip" : "available"} · {r.vehicle}
                    </p>
                  </div>
                  {canAct && d && !r.onTrip ? <AssignRiderButton requestId={d.id} riderId={r.id} riderName={r.name} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pt-3 text-[13px] text-muted">No riders are online right now. Dispatch keeps offering it as riders come online.</p>
          )}
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {customerTel ? (
          <a href={customerTel} className={buttonClasses({ variant: "secondary", size: "md" })}>
            <Phone className="size-4" aria-hidden />
            Call customer
          </a>
        ) : null}
        {kitchenTel ? (
          <a href={kitchenTel} className={buttonClasses({ variant: "secondary", size: "md" })}>
            <Phone className="size-4" aria-hidden />
            Call kitchen
          </a>
        ) : null}
        {riderTel && !finding ? (
          <a href={riderTel} className={buttonClasses({ variant: "secondary", size: "md" })}>
            <Phone className="size-4" aria-hidden />
            Call rider
          </a>
        ) : null}
      </div>

      {canAct && canCancel(order.status) ? (
        <CancelOrderForm orderId={order.id} orderNumber={order.orderNumber} paid={order.paymentStatus === "paid"} />
      ) : null}
    </Card>
  );
}
