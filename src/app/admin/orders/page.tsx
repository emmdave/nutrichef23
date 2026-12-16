import { RoleScreen } from "@/components/auth/role-screen";
import { OrdersView } from "@/components/admin/orders-view";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { orderTabFromParam, searchPattern } from "@/lib/admin/core";
import { countLiveOrders, getDispatchDetail, listAdminOrders, listAttention, listRidersNear } from "@/lib/admin/server";

// Admin · Orders & dispatch. ?tab= picks the list, ?q= searches, ?order= opens the dispatch panel
// (the first order in the list when none is picked). Refreshes every 20 seconds.
export default function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <RoleScreen role="admin" adminSection="orders">
      <Orders searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("admin", "orders")]);
  if (!access.ok) return null;
  const role = access.session.adminRole;
  const canAct = role === "super_admin" || role === "operations";
  const now = new Date();
  const tab = orderTabFromParam(params.tab);
  const search = typeof params.q === "string" ? params.q.slice(0, 60) : "";
  const [attention, live] = await Promise.all([listAttention(200), countLiveOrders()]);
  const attentionIds = [...new Set(attention.map((a) => a.orderId))];
  const orders = await listAdminOrders(tab, searchPattern(search), now, attentionIds);

  const picked = typeof params.order === "string" && isUuid(params.order) ? params.order : (orders[0]?.id ?? null);
  const selected = picked ? await getDispatchDetail(picked) : null;
  const riders = selected?.delivery?.status === "finding_rider" && canAct ? await listRidersNear(selected.delivery.id) : null;

  return (
    <>
      <LiveRefresh seconds={20} />
      <OrdersView
        tab={tab}
        search={search}
        counts={{ live, attention: attentionIds.length }}
        orders={orders}
        attentionIds={attentionIds}
        selected={selected}
        riders={riders}
        canAct={canAct}
        now={now}
      />
    </>
  );
}
