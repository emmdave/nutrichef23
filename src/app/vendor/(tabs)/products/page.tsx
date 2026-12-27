import { RoleScreen } from "@/components/auth/role-screen";
import { VendorProductsView } from "@/components/vendor/products-view";
import { NoShop } from "@/components/vendor/today-view";
import { checkAccess } from "@/lib/auth/session";
import { getVendorShop, listIngredients, listProducts } from "@/lib/vendor/server";

// Vendor · Products & stock: ?tab=blends for Blends & bowls, Ingredients otherwise.
export default function VendorProductsPage({ searchParams }: PageProps<"/vendor/products">) {
  return (
    <RoleScreen role="fruit_and_blend">
      <Products searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/vendor/products">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("fruit_and_blend")]);
  if (!access.ok) return null;
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  const [ingredients, products] = await Promise.all([listIngredients(shop.id), listProducts(shop.id)]);
  return <VendorProductsView shop={shop} tab={params.tab === "blends" ? "blends" : "ingredients"} ingredients={ingredients} products={products} />;
}
