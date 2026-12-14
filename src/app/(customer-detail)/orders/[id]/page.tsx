import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { OrderTrackingView } from "@/components/customer/order-tracking-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getOrderTracking } from "@/lib/tracking/server";

// Order tracking (canvas: "Order tracking"). Only the order's own customer can open it: riders and
// kitchens can read the order but have their own apps, and never see the delivery code.
export default function OrderPage({ params }: PageProps<"/orders/[id]">) {
  return (
    <RoleScreen role="customer">
      <Order params={params} />
    </RoleScreen>
  );
}

async function Order({ params }: { params: PageProps<"/orders/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const order = await getOrderTracking(id, access.session.userId);
  if (!order) notFound();
  return <OrderTrackingView order={order} />;
}
