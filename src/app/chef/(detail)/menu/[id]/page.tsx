import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { DishForm } from "@/components/chef/dish-form";
import { NoKitchen } from "@/components/chef/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getDish, getKitchen } from "@/lib/chef/server";

export default function EditDishPage({ params }: PageProps<"/chef/menu/[id]">) {
  return (
    <RoleScreen role="chef">
      <EditDish params={params} />
    </RoleScreen>
  );
}

async function EditDish({ params }: { params: PageProps<"/chef/menu/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("chef")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const kitchen = await getKitchen(access.session.userId);
  if (!kitchen) return <NoKitchen />;
  const dish = await getDish(kitchen.id, id);
  if (!dish) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/chef/menu" title="Edit dish" />
      <DishForm dish={dish} userId={access.session.userId} />
    </main>
  );
}
