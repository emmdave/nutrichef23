import { ShoppingBag } from "lucide-react";
import { RoleScreen } from "@/components/auth/role-screen";
import { CheckoutView } from "@/components/customer/checkout-view";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { scheduleWindow } from "@/lib/checkout/core";
import { getCheckout } from "@/lib/checkout/server";

// Cart and checkout in one screen, as on the canvas ("Checkout").
export default function CartPage() {
  return (
    <RoleScreen role="customer">
      <Checkout />
    </RoleScreen>
  );
}

async function Checkout() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const data = await getCheckout(access.session.userId);

  if (!data.cart.lines.length) {
    return (
      <main className="flex flex-1 flex-col">
        <TopBar title="Your cart" backHref="/" />
        <div className="px-5 pt-4">
          <EmptyState
            Icon={ShoppingBag}
            title="Your cart is empty"
            actions={
              <ButtonLink href="/explore" block>
                Find a chef
              </ButtonLink>
            }
          >
            Add dishes from a chef&apos;s menu and they&apos;ll show up here.
          </EmptyState>
        </div>
      </main>
    );
  }

  // A fresh reference per visit: a retry or double tap reuses it, so only one order is made.
  return <CheckoutView data={data} checkoutReference={crypto.randomUUID()} schedule={scheduleWindow(new Date())} />;
}
