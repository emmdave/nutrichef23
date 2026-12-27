import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { StorefrontView, parseStorefrontTab } from "@/components/customer/storefront-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getCart, storefrontCart } from "@/lib/cart/server";
import { firstParam } from "@/lib/marketplace/format";
import { getDeliveryFrom, getStorefront, listReviews } from "@/lib/marketplace/queries";

export default function ChefStorefrontPage({ params, searchParams }: PageProps<"/chefs/[id]">) {
  return (
    <RoleScreen role="customer">
      <Storefront params={params} searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Storefront({
  params,
  searchParams,
}: {
  params: PageProps<"/chefs/[id]">["params"];
  searchParams: PageProps<"/chefs/[id]">["searchParams"];
}) {
  const [{ id }, query, access] = await Promise.all([params, searchParams, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();

  const tab = parseStorefrontTab(firstParam(query.tab));
  // Only verified chefs have a storefront; anyone else is "not found", even for admins and the chef.
  const [store, deliveryFrom, cart, reviews] = await Promise.all([
    getStorefront(id),
    getDeliveryFrom(),
    getCart(access.session.userId),
    tab === "reviews" ? listReviews(id) : Promise.resolve(null),
  ]);
  if (!store) notFound();

  return (
    <StorefrontView
      chef={store.chef}
      menu={store.menu}
      reviews={reviews}
      tab={tab}
      cart={storefrontCart(cart, id)}
      deliveryFrom={deliveryFrom}
      basePath={`/chefs/${id}`}
    />
  );
}
