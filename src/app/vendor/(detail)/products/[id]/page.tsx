import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { ProductForm } from "@/components/vendor/product-form";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getProduct, getVendorShop, listIngredients } from "@/lib/vendor/server";

export default function EditProductPage({ params }: PageProps<"/vendor/products/[id]">) {
  return (
    <RoleScreen role="fruit_and_blend">
      <EditProduct params={params} />
    </RoleScreen>
  );
}

async function EditProduct({ params }: { params: PageProps<"/vendor/products/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("fruit_and_blend")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  const [product, ingredients] = await Promise.all([getProduct(shop.id, id), listIngredients(shop.id)]);
  if (!product) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/products?tab=blends" title="Edit product" />
      <ProductForm product={product} ingredients={ingredients} />
    </main>
  );
}
