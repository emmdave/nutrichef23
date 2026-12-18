import { RoleScreen } from "@/components/auth/role-screen";
import { OrdersView } from "@/components/customer/orders-view";
import { checkAccess } from "@/lib/auth/session";
import { listMyOrders } from "@/lib/tracking/server";

export default function OrdersPage() {
  return (
    <RoleScreen role="customer">
      <Orders />
    </RoleScreen>
  );
}

async function Orders() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  return <OrdersView orders={await listMyOrders(access.session.userId)} />;
}
