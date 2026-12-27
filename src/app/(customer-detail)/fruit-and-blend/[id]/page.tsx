import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { ShopView } from "@/components/fruit-and-blend/shop-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getCart, storefrontCart } from "@/lib/cart/server";
import { getShop } from "@/lib/fruit-and-blend/queries";

// Fruit & Blend · Shop (customer). Only verified shops have a page; anyone else is "not found".
export default function ShopPage({ params }: PageProps<"/fruit-and-blend/[id]">) {
  return (
    <RoleScreen role="customer">
      <ShopBody params={params} />
    </RoleScreen>
  );
}

async function ShopBody({ params }: { params: PageProps<"/fruit-and-blend/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const [shop, cart] = await Promise.all([getShop(id), getCart(access.session.userId)]);
  if (!shop) notFound();
  return <ShopView data={shop} cart={storefrontCart(cart, id, "fruit_and_blend")} />;
}
