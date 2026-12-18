import { RoleScreen } from "@/components/auth/role-screen";
import { ShopsView } from "@/components/fruit-and-blend/shops-view";
import { listShops } from "@/lib/fruit-and-blend/queries";

// Fruit & Blend: verified juice and smoothie shops.
export default function FruitAndBlendPage() {
  return (
    <RoleScreen role="customer">
      <Shops />
    </RoleScreen>
  );
}

async function Shops() {
  return <ShopsView shops={await listShops()} />;
}
