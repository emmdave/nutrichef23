import { CupSoda, Store } from "lucide-react";
import { orderLabel } from "@/lib/chef/core";
import type { KitchenOrder, TodayStats } from "@/lib/chef/server";
import { joinNames, lowStockAlert, stockLevel } from "@/lib/fruit-and-blend/core";
import type { Ingredient, VendorShop } from "@/lib/vendor/server";
import { formatNaira } from "@/lib/format";
import { Banner } from "@/components/ui/banner";
import { Card, SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard, StatRow } from "@/components/ui/stat";
import { MarkReadyButton } from "@/components/chef/order-actions";
import { NewOrderCard } from "@/components/chef/order-cards";
import { ShopOpenPill } from "./controls";

export type VendorTodayData = {
  shop: VendorShop;
  stats: TodayStats;
  ingredients: Ingredient[];
  newOrders: KitchenOrder[];
  queue: KitchenOrder[];
  now: Date;
};

/** "₦18.4k" once a day's sales no longer fit the small tile. */
function compactNaira(n: number): string {
  if (n < 10000) return formatNaira(n);
  return `₦${(Math.floor(n / 100) / 10).toLocaleString("en-NG", { maximumFractionDigits: 1 })}k`;
}

const itemsLine = (o: KitchenOrder) => o.items.map((i) => `${i.quantity}× ${i.name}`).join(" · ");

/** Vendor · Today: open pill, sales / orders / low stock, the stock alert and the blend queue. */
export function VendorTodayView({ shop, stats, ingredients, newOrders, queue, now }: VendorTodayData) {
  const lowCount = ingredients.filter((i) => stockLevel(i.stock, i.lowAt) !== "ok").length;
  const alert = lowStockAlert(ingredients, new Map(ingredients.map((i) => [i.id, i.usedBy])));

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">Fruit &amp; Blend vendor</p>
          <h1 className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">{shop.name}</h1>
        </div>
        <ShopOpenPill open={shop.isOnline} />
      </header>

      <ShopVerificationNotice shop={shop} />

      <StatRow>
        <StatCard value={<span title={formatNaira(stats.earnedToday)}>{compactNaira(stats.earnedToday)}</span>} label="Sales today" />
        <StatCard value={stats.ordersToday} label="Orders" />
        <StatCard value={lowCount} label="Low stock" />
      </StatRow>

      {alert ? (
        <Banner tone="attention" href="/vendor/products" title={`${alert.ingredient} ${alert.level === "out" ? "is out of stock." : "is running low."}`}>
          {alert.blends.length
            ? alert.level === "out"
              ? `${joinNames(alert.blends)} ${alert.blends.length === 1 ? "is" : "are"} hidden until you restock.`
              : `${joinNames(alert.blends)} will hide when it runs out.`
            : "Restock it from Products."}
          {alert.others ? ` ${alert.others} more ${alert.others === 1 ? "ingredient is" : "ingredients are"} low.` : ""}
        </Banner>
      ) : null}

      <section aria-labelledby="queue" className="flex flex-col gap-2.5">
        <SectionHeader title={<span id="queue">Blend queue</span>} action={{ label: "All orders", href: "/vendor/orders" }} />
        {newOrders.map((o) => (
          <NewOrderCard key={o.id} order={o} responseMins={stats.responseMins} now={now} kind="fruit_and_blend" />
        ))}
        {queue.map((o) => {
          const blending = o.status === "accepted" || o.status === "preparing";
          return (
            <Card key={o.id} as="article" padding="lg" aria-label={`Order ${o.orderNumber}`} className={blending ? "flex items-center gap-3" : "flex items-center gap-3 bg-[#fbfaf7]"}>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-extrabold text-ink">
                  {orderLabel(o.orderNumber)} · {blending ? "Blending" : "Ready"}
                  {o.isTest ? <span className="font-semibold text-muted"> · Test</span> : null}
                </h3>
                <p className="truncate text-xs text-muted">{itemsLine(o)}</p>
                {o.items.some((i) => i.detail) ? (
                  <p className="truncate text-xs text-muted">Custom: {o.items.filter((i) => i.detail).map((i) => i.detail).join(" · ")}</p>
                ) : null}
                {!blending ? (
                  <p className="text-xs font-semibold text-primary">
                    {o.status === "rider_assigned" ? (o.riderName ? `${o.riderName} is coming to collect it` : "A rider is on the way") : "Finding a rider"}
                  </p>
                ) : null}
              </div>
              {blending ? <MarkReadyButton orderId={o.id} emphasis={false} kind="fruit_and_blend" label="Ready" compact /> : null}
            </Card>
          );
        })}
        {!newOrders.length && !queue.length ? (
          <EmptyState Icon={CupSoda} title={shop.isOnline ? "Waiting for orders" : "Your shop is closed"}>
            {shop.isOnline
              ? "New orders appear here with a few minutes to accept them. Keep this screen open."
              : "Tap Closed at the top when you're ready to blend and customers nearby can order."}
          </EmptyState>
        ) : null}
      </section>
    </main>
  );
}

/** Shown while customers can't see the shop. */
export function ShopVerificationNotice({ shop }: { shop: VendorShop }) {
  if (shop.verification === "verified") return null;
  const text: Record<Exclude<VendorShop["verification"], "verified">, { title: string; body: string; tone: "info" | "danger" | "attention" }> = {
    pending: { title: "Verification in progress.", body: "Customers can't see your shop yet. You can add your stock and products meanwhile.", tone: "info" },
    expired: { title: "Your verification has expired.", body: "Customers can't see your shop. Upload your renewed documents.", tone: "attention" },
    suspended: { title: "Your shop is paused.", body: "Customers can't see it right now. Contact NutriChef support.", tone: "danger" },
    rejected: { title: "Verification wasn't approved.", body: "Customers can't see your shop. Check your documents.", tone: "danger" },
  };
  const t = text[shop.verification];
  return (
    <Banner tone={t.tone} title={t.title} href={shop.verification === "suspended" ? undefined : "/vendor/account/documents"}>
      {t.body}
    </Banner>
  );
}

/** For a vendor whose shop listing hasn't been created yet (approval sets it up). */
export function NoShop() {
  return (
    <main className="px-5 pt-10">
      <EmptyState Icon={Store} title="Your shop is being set up">
        We create your shop when your application is approved. If it was approved and you still see this, contact NutriChef support.
      </EmptyState>
    </main>
  );
}
