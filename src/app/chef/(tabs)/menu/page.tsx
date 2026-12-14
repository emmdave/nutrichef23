import { RoleScreen } from "@/components/auth/role-screen";
import { MenuView } from "@/components/chef/menu-view";
import { NoKitchen } from "@/components/chef/today-view";
import { checkAccess } from "@/lib/auth/session";
import { getKitchen, listDishes } from "@/lib/chef/server";

// Chef · Menu.
export default function ChefMenuPage({ searchParams }: PageProps<"/chef/menu">) {
  return (
    <RoleScreen role="chef">
      <Menu searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Menu({ searchParams }: { searchParams: PageProps<"/chef/menu">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("chef")]);
  if (!access.ok) return null;
  const kitchen = await getKitchen(access.session.userId);
  if (!kitchen) return <NoKitchen />;
  const category = typeof params.category === "string" && params.category.length <= 40 ? params.category : null;
  return <MenuView dishes={await listDishes(kitchen.id)} category={category} />;
}
