import { RoleScreen } from "@/components/auth/role-screen";
import { HoursForm } from "@/components/chef/hours-form";
import { NoKitchen } from "@/components/chef/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getKitchen } from "@/lib/chef/server";

export default function ChefHoursPage() {
  return (
    <RoleScreen role="chef">
      <Hours />
    </RoleScreen>
  );
}

async function Hours() {
  const access = await checkAccess("chef");
  if (!access.ok) return null;
  const kitchen = await getKitchen(access.session.userId);
  if (!kitchen) return <NoKitchen />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/chef/account" title="Opening hours" />
      <HoursForm days={kitchen.openingDays} opensAt={kitchen.opensAt} closesAt={kitchen.closesAt} />
    </main>
  );
}
