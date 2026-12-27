import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { BlendBuilder } from "@/components/fruit-and-blend/blend-builder";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getShop } from "@/lib/fruit-and-blend/queries";

// Build your own blend, for shops that offer it.
export default function BlendPage({ params }: PageProps<"/fruit-and-blend/[id]/blend">) {
  return (
    <RoleScreen role="customer">
      <BlendBody params={params} />
    </RoleScreen>
  );
}

async function BlendBody({ params }: { params: PageProps<"/fruit-and-blend/[id]/blend">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const shop = await getShop(id);
  if (!shop?.builder) notFound();
  return <BlendBuilder shop={{ id: shop.shop.id, name: shop.shop.name }} basePrice={shop.builder.basePrice} ingredients={shop.builder.ingredients} />;
}
