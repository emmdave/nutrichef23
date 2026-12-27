import { ReceiptText } from "lucide-react";
import { KITCHEN_TABS, TAB_LABEL, type KitchenKind, type KitchenTab } from "@/lib/chef/core";
import type { KitchenOrder } from "@/lib/chef/server";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/tabs";
import { DoneRow, NewOrderCard, PreparingCard, ReadyCard } from "./order-cards";

const VENDOR_EMPTY: Record<KitchenTab, { title: string; body: string }> = {
  new: { title: "No new orders", body: "New orders show here and on Today. You'll have a few minutes to accept each one." },
  preparing: { title: "Nothing blending", body: "Orders you accept move here until you mark them ready." },
  ready: { title: "Nothing waiting for a rider", body: "Orders you mark ready wait here until a rider collects them." },
  done: { title: "No finished orders yet", body: "Delivered and declined orders show here." },
};

const EMPTY: Record<KitchenTab, { title: string; body: string }> = {
  new: { title: "No new orders", body: "New orders show here and on Today. You'll have a few minutes to accept each one." },
  preparing: { title: "Nothing cooking", body: "Orders you accept move here until you mark them ready." },
  ready: { title: "Nothing waiting for a rider", body: "Orders you mark ready wait here until a rider collects them." },
  done: { title: "No finished orders yet", body: "Delivered and declined orders show here." },
};

/** Chef · Orders: New · Preparing · Ready · Done. */
export function KitchenOrdersView({
  tab,
  counts,
  orders,
  responseMins,
  now,
  kind = "chef",
}: {
  kind?: KitchenKind;
  tab: KitchenTab;
  counts: Record<KitchenTab, number>;
  orders: KitchenOrder[];
  responseMins: number;
  now: Date;
}) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Orders</h1>
      <SegmentedControl
        label="Order status"
        value={tab}
        items={KITCHEN_TABS.map((t) => ({
          value: t,
          label: TAB_LABEL[t],
          count: t === "done" ? undefined : counts[t],
          href: `${kind === "chef" ? "/chef" : "/vendor"}/orders?tab=${t}`,
        }))}
      />
      <div role="tabpanel" aria-label={TAB_LABEL[tab]} className="flex flex-col gap-3">
        {!orders.length ? (
          <EmptyState Icon={ReceiptText} title={(kind === "chef" ? EMPTY : VENDOR_EMPTY)[tab].title}>
            {(kind === "chef" ? EMPTY : VENDOR_EMPTY)[tab].body}
          </EmptyState>
        ) : tab === "new" ? (
          orders.map((o) => <NewOrderCard key={o.id} order={o} responseMins={responseMins} now={now} kind={kind} />)
        ) : tab === "preparing" ? (
          orders.map((o, i) => <PreparingCard key={o.id} order={o} now={now} emphasis={i === 0} kind={kind} />)
        ) : tab === "ready" ? (
          orders.map((o) => <ReadyCard key={o.id} order={o} />)
        ) : (
          <ul className="divide-y divide-divider overflow-hidden rounded-card-lg border border-border bg-card">
            {orders.map((o) => (
              <DoneRow key={o.id} order={o} now={now} />
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
