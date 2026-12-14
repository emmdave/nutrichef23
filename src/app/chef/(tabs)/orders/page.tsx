import { RoleScreen } from "@/components/auth/role-screen";
import { KitchenOrdersView } from "@/components/chef/orders-view";
import { NoKitchen } from "@/components/chef/today-view";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { checkAccess } from "@/lib/auth/session";
import { TAB_STATUSES, isKitchenTab } from "@/lib/chef/core";
import { countKitchenTabs, getKitchen, getTodayStats, listKitchenOrders } from "@/lib/chef/server";

// Chef · Orders: New · Preparing · Ready · Done, switched by ?tab=.
export default function ChefOrdersPage({ searchParams }: PageProps<"/chef/orders">) {
  return (
    <RoleScreen role="chef">
      <Orders searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/chef/orders">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("chef")]);
  if (!access.ok) return null;
  const userId = access.session.userId;
  const kitchen = await getKitchen(userId);
  if (!kitchen) return <NoKitchen />;
  const now = new Date();
  const counts = await countKitchenTabs(userId);
  const requested = typeof params.tab === "string" ? params.tab : null;
  // Without a tab, open the first one with something in it.
  const tab = isKitchenTab(requested) ? requested : counts.new ? "new" : counts.preparing ? "preparing" : counts.ready ? "ready" : "new";
  const [orders, stats] = await Promise.all([
    listKitchenOrders(userId, TAB_STATUSES[tab], tab === "done" ? { limit: 40, newestFirst: true } : {}),
    getTodayStats(userId, now),
  ]);
  return (
    <>
      {tab === "done" ? null : <LiveRefresh seconds={20} />}
      <KitchenOrdersView tab={tab} counts={counts} orders={orders} responseMins={stats.responseMins} now={now} />
    </>
  );
}
