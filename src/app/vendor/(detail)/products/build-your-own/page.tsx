import { RoleScreen } from "@/components/auth/role-screen";
import { BuildYourOwnForm } from "@/components/vendor/settings-forms";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getVendorShop, listIngredients } from "@/lib/vendor/server";

export default function BuildYourOwnPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <BuildYourOwn />
    </RoleScreen>
  );
}

async function BuildYourOwn() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  const offered = (await listIngredients(shop.id))
    .filter((i) => i.inBuildYourOwn && i.kind !== "other")
    .map((i) => ({ name: i.name, kind: i.kind, extraPrice: i.extraPrice }));
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/products?tab=blends" title="Build your own blend" />
      <BuildYourOwnForm price={shop.customBlendPrice} offered={offered} />
    </main>
  );
}
