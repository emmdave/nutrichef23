import { RoleScreen } from "@/components/auth/role-screen";
import { NoKitchen, TodayView } from "@/components/chef/today-view";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { checkAccess } from "@/lib/auth/session";
import { TAB_STATUSES } from "@/lib/chef/core";
import { getKitchen, getTodayStats, listKitchenOrders } from "@/lib/chef/server";

// Chef · Today. Refreshes every 20 seconds so new orders show up without reloading.
export default function ChefTodayPage() {
  return (
    <RoleScreen role="chef">
      <Today />
    </RoleScreen>
  );
}

async function Today() {
  const access = await checkAccess("chef");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const now = new Date();
  const kitchen = await getKitchen(userId);
  if (!kitchen) return <NoKitchen />;
  const [stats, newOrders, inKitchen] = await Promise.all([
    getTodayStats(userId, now),
    listKitchenOrders(userId, TAB_STATUSES.new),
    listKitchenOrders(userId, [...TAB_STATUSES.preparing, ...TAB_STATUSES.ready]),
  ]);
  return (
    <>
      <LiveRefresh seconds={20} />
      <TodayView kitchen={kitchen} stats={stats} newOrders={newOrders} inKitchen={inKitchen} now={now} />
    </>
  );
}
