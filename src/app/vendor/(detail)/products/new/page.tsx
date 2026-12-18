import { RoleScreen } from "@/components/auth/role-screen";
import { ProductForm } from "@/components/vendor/product-form";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getVendorShop, listIngredients } from "@/lib/vendor/server";

export default function NewProductPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <NewProduct />
    </RoleScreen>
  );
}

async function NewProduct() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/products?tab=blends" title="Add product" />
      <ProductForm product={null} ingredients={await listIngredients(shop.id)} />
    </main>
  );
}
