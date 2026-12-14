import { RoleScreen } from "@/components/auth/role-screen";
import { KitchenOrdersView } from "@/components/chef/orders-view";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { NoShop } from "@/components/vendor/today-view";
import { checkAccess } from "@/lib/auth/session";
import { TAB_STATUSES, isKitchenTab } from "@/lib/chef/core";
import { countKitchenTabs, getTodayStats, listKitchenOrders } from "@/lib/chef/server";
import { getVendorShop } from "@/lib/vendor/server";

// Vendor · Orders: New · Blending · Ready · Done, switched by ?tab= (same flow as the chef's).
export default function VendorOrdersPage({ searchParams }: PageProps<"/vendor/orders">) {
  return (
    <RoleScreen role="fruit_and_blend">
      <Orders searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/vendor/orders">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("fruit_and_blend")]);
  if (!access.ok) return null;
  const userId = access.session.userId;
  const shop = await getVendorShop(userId);
  if (!shop) return <NoShop />;
  const kind = "fruit_and_blend";
  const now = new Date();
  const counts = await countKitchenTabs(userId, kind);
  const requested = typeof params.tab === "string" ? params.tab : null;
  const tab = isKitchenTab(requested) ? requested : counts.new ? "new" : counts.preparing ? "preparing" : counts.ready ? "ready" : "new";
  const [orders, stats] = await Promise.all([
    listKitchenOrders(userId, TAB_STATUSES[tab], tab === "done" ? { limit: 40, newestFirst: true, kind } : { kind }),
    getTodayStats(userId, now, kind),
  ]);
  return (
    <>
      {tab === "done" ? null : <LiveRefresh seconds={20} />}
      <KitchenOrdersView tab={tab} counts={counts} orders={orders} responseMins={stats.responseMins} now={now} kind={kind} />
    </>
  );
}
