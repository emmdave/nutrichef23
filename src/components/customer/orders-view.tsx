import { ReceiptText } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { formatScheduled } from "@/lib/checkout/core";
import { isActive, statusBadge } from "@/lib/tracking/core";
import type { OrderSummary } from "@/lib/tracking/server";
import { Badge } from "@/components/ui/badge";
import { SectionLabel } from "@/components/ui/card";
import { EmptyState, buttonPrimary } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";

/** The Orders tab: orders still on their way first, then past orders. Each opens its tracking screen. */
export function OrdersView({ orders, now = new Date() }: { orders: OrderSummary[]; now?: Date }) {
  const active = orders.filter((o) => isActive(o.status));
  const past = orders.filter((o) => !isActive(o.status));

  return (
    <main className="flex flex-1 flex-col pb-24">
      <PageHeader title="Orders">Track what&apos;s on the way and see past orders.</PageHeader>
      <div className="flex flex-col gap-5 px-5">
        {!orders.length ? (
          <EmptyState
            Icon={ReceiptText}
            title="No orders yet"
            actions={
              <Link href="/explore" className={buttonPrimary}>
                Find a chef
              </Link>
            }
          >
            When you order from a chef, you can follow it here until it reaches you.
          </EmptyState>
        ) : null}
        {active.length ? <Group title="On the way" orders={active} now={now} /> : null}
        {past.length ? <Group title="Past orders" orders={past} now={now} /> : null}
      </div>
    </main>
  );
}

function Group({ title, orders, now }: { title: string; orders: OrderSummary[]; now: Date }) {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      <ListGroup>
        {orders.map((o) => {
          const badge = statusBadge(o.status);
          return (
            <ListRow
              key={o.id}
              href={`/orders/${o.id}`}
              title={o.kitchenName}
              subtitle={`${formatNaira(o.total)} · ${formatScheduled(new Date(o.createdAt), now)}${o.isTest ? " · Test" : ""}`}
              trailing={<Badge tone={badge.tone}>{badge.label}</Badge>}
            />
          );
        })}
      </ListGroup>
    </section>
  );
}
