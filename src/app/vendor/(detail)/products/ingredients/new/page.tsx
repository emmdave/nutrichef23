import { RoleScreen } from "@/components/auth/role-screen";
import { IngredientForm } from "@/components/vendor/ingredient-form";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getVendorShop } from "@/lib/vendor/server";

export default function NewIngredientPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <NewIngredient />
    </RoleScreen>
  );
}

async function NewIngredient() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  if (!(await getVendorShop(access.session.userId))) return <NoShop />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/products" title="Add ingredient" />
      <IngredientForm ingredient={null} />
    </main>
  );
}
