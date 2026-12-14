import Link from "next/link";
import { Bell, ChevronRight, CookingPot } from "lucide-react";
import type { Kitchen, KitchenOrder, TodayStats } from "@/lib/chef/server";
import { formatNaira } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { NotifyDot } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { IconLink } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard, StatRow } from "@/components/ui/stat";
import { KitchenRowContent, NewOrderCard } from "./order-cards";
import { OpenSwitch } from "./switches";

export type TodayData = {
  kitchen: Kitchen;
  stats: TodayStats;
  newOrders: KitchenOrder[];
  inKitchen: KitchenOrder[];
  now: Date;
};

/** Chef · Today: open switch, today's numbers, new orders to answer and what is cooking. */
export function TodayView({ kitchen, stats, newOrders, inKitchen, now }: TodayData) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-center gap-3">
        <Avatar name={kitchen.ownerName} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">Chef kitchen</p>
          <h1 className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">{kitchen.name}</h1>
        </div>
        <IconLink href="/notifications" label={stats.unread ? `Notifications, ${stats.unread} unread` : "Notifications"}>
          <Bell className="size-5" aria-hidden />
          {stats.unread ? <NotifyDot className="top-2.5 right-3" label="" /> : null}
        </IconLink>
      </header>

      <VerificationNotice kitchen={kitchen} />
      <OpenSwitch open={kitchen.isOnline} area={kitchen.area} />

      <StatRow>
        <StatCard value={formatNaira(stats.earnedToday)} label="Earned today" />
        <StatCard value={stats.ordersToday} label="Orders today" />
        <StatCard value={kitchen.rating === null ? "New" : kitchen.rating.toFixed(1)} label={kitchen.rating === null ? "No ratings yet" : "Rating"} />
      </StatRow>

      {newOrders.length ? (
        <section aria-labelledby="new-orders" className="flex flex-col gap-2.5">
          <h2 id="new-orders" className="flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.01em] text-ink">
            <span aria-hidden className="size-2 rounded-full bg-orange" />
            {newOrders.length === 1 ? "New order" : `${newOrders.length} new orders`}
          </h2>
          {newOrders.map((o) => (
            <NewOrderCard key={o.id} order={o} responseMins={stats.responseMins} now={now} />
          ))}
        </section>
      ) : null}

      <section aria-labelledby="in-kitchen" className="flex flex-col gap-2.5">
        <SectionHeader title={<span id="in-kitchen">In the kitchen</span>} action={{ label: "All orders", href: "/chef/orders" }} />
        {inKitchen.length ? (
          <ul className="flex flex-col gap-2">
            {inKitchen.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/chef/orders?tab=${o.status === "preparing" || o.status === "accepted" ? "preparing" : "ready"}`}
                  className="flex items-center gap-3 rounded-card border border-border bg-card px-3.5 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <KitchenRowContent order={o} now={now} />
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : newOrders.length ? (
          <p className="px-1 text-sm text-muted">Nothing cooking yet. Accepted orders show here.</p>
        ) : (
          <EmptyState Icon={CookingPot} title={kitchen.isOnline ? "Waiting for orders" : "Your kitchen is closed"}>
            {kitchen.isOnline
              ? "New orders appear here with a few minutes to accept them. Keep this screen open."
              : "Switch on when you're ready to cook and customers nearby can order."}
          </EmptyState>
        )}
      </section>
    </main>
  );
}

/** Shown while customers can't see the kitchen. */
export function VerificationNotice({ kitchen }: { kitchen: Kitchen }) {
  if (kitchen.verification === "verified") return null;
  const text: Record<Exclude<Kitchen["verification"], "verified">, { title: string; body: string; tone: "info" | "danger" | "attention" }> = {
    pending: { title: "Verification in progress.", body: "Customers can't see your kitchen yet. You can set up your menu meanwhile.", tone: "info" },
    expired: { title: "Your verification has expired.", body: "Customers can't see your kitchen. Upload your renewed documents.", tone: "attention" },
    suspended: { title: "Your kitchen is paused.", body: "Customers can't see it right now. Contact NutriChef support.", tone: "danger" },
    rejected: { title: "Verification wasn't approved.", body: "Customers can't see your kitchen. Check your documents.", tone: "danger" },
  };
  const t = text[kitchen.verification];
  return (
    <Banner tone={t.tone} title={t.title} href={kitchen.verification === "suspended" ? undefined : "/chef/account/documents"}>
      {t.body}
    </Banner>
  );
}

/** For a chef role whose kitchen listing hasn't been created yet (approval sets it up). */
export function NoKitchen() {
  return (
    <main className="px-5 pt-10">
      <EmptyState Icon={CookingPot} title="Your kitchen is being set up">
        We create your kitchen when your application is approved. If it was approved and you still see this, contact NutriChef support.
      </EmptyState>
    </main>
  );
}
