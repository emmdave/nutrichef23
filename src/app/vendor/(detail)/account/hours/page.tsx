import { RoleScreen } from "@/components/auth/role-screen";
import { ShopHoursForm } from "@/components/vendor/settings-forms";
import { NoShop } from "@/components/vendor/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getVendorShop } from "@/lib/vendor/server";

export default function VendorHoursPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <Hours />
    </RoleScreen>
  );
}

async function Hours() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const shop = await getVendorShop(access.session.userId);
  if (!shop) return <NoShop />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/account" title="Opening hours" />
      <ShopHoursForm opensAt={shop.openingTime} closesAt={shop.closingTime} />
    </main>
  );
}
