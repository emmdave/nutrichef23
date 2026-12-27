import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { IngredientForm } from "@/components/vendor/ingredient-form";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getIngredient, getVendorShop } from "@/lib/vendor/server";

export default function EditIngredientPage({ params }: PageProps<"/vendor/products/ingredients/[id]">) {
  return (
    <RoleScreen role="fruit_and_blend">
      <EditIngredient params={params} />
    </RoleScreen>
  );
}

async function EditIngredient({ params }: { params: PageProps<"/vendor/products/ingredients/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("fruit_and_blend")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  const ingredient = await getIngredient(shop.id, id);
  if (!ingredient) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/products" title="Edit ingredient" />
      <IngredientForm ingredient={ingredient} />
    </main>
  );
}
