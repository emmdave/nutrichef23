import { RoleScreen } from "@/components/auth/role-screen";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { NoShop, VendorTodayView } from "@/components/vendor/today-view";
import { checkAccess } from "@/lib/auth/session";
import { TAB_STATUSES } from "@/lib/chef/core";
import { getTodayStats, listKitchenOrders } from "@/lib/chef/server";
import { getVendorShop, listIngredients } from "@/lib/vendor/server";

// Vendor · Today. Refreshes every 20 seconds so new orders show up without reloading.
export default function VendorTodayPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <Today />
    </RoleScreen>
  );
}

async function Today() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const now = new Date();
  const shop = await getVendorShop(userId);
  if (!shop) return <NoShop />;
  const kind = "fruit_and_blend";
  const [stats, ingredients, newOrders, queue] = await Promise.all([
    getTodayStats(userId, now, kind),
    listIngredients(shop.id),
    listKitchenOrders(userId, TAB_STATUSES.new, { kind }),
    listKitchenOrders(userId, [...TAB_STATUSES.preparing, ...TAB_STATUSES.ready], { kind }),
  ]);
  return (
    <>
      <LiveRefresh seconds={20} />
      <VendorTodayView shop={shop} stats={stats} ingredients={ingredients} newOrders={newOrders} queue={queue} now={now} />
    </>
  );
}
