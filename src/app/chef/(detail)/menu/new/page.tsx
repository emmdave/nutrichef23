import { RoleScreen } from "@/components/auth/role-screen";
import { DishForm } from "@/components/chef/dish-form";
import { NoKitchen } from "@/components/chef/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getKitchen } from "@/lib/chef/server";

export default function NewDishPage() {
  return (
    <RoleScreen role="chef">
      <NewDish />
    </RoleScreen>
  );
}

async function NewDish() {
  const access = await checkAccess("chef");
  if (!access.ok) return null;
  const kitchen = await getKitchen(access.session.userId);
  if (!kitchen) return <NoKitchen />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/chef/menu" title="Add dish" />
      <DishForm dish={null} userId={access.session.userId} />
    </main>
  );
}
