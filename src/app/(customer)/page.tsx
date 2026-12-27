import { RoleScreen } from "@/components/auth/role-screen";
import { HomeView } from "@/components/customer/home-view";
import { displayName } from "@/components/auth/account-card";
import { checkAccess } from "@/lib/auth/session";
import { getCart } from "@/lib/cart/server";
import { greetingFor, lagosHour } from "@/lib/marketplace/format";
import { countUnreadNotifications, getDeliverTo, getDeliveryFrom, listChefs } from "@/lib/marketplace/queries";

export default function Home() {
  return (
    <RoleScreen role="customer">
      <HomeBody />
    </RoleScreen>
  );
}

async function HomeBody() {
  const access = await checkAccess("customer");
  if (!access.ok) return null; // RoleScreen already showed the reason.
  const { session } = access;
  const [chefs, deliveryFrom, deliverTo, unreadNotifications, cart] = await Promise.all([
    listChefs({ limit: 10 }),
    getDeliveryFrom(),
    getDeliverTo(session.userId),
    countUnreadNotifications(session.userId),
    getCart(session.userId),
  ]);
  const name = displayName(session);
  return (
    <HomeView
      greeting={greetingFor(lagosHour(new Date()))}
      firstName={session.fullName ? name.split(" ")[0] : null}
      deliverTo={deliverTo}
      unreadNotifications={unreadNotifications}
      cartCount={cart.count}
      chefs={chefs}
      deliveryFrom={deliveryFrom}
    />
  );
}
