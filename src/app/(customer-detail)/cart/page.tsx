import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

// Cart and checkout are the next task; the cart is already saved by the storefront.
export default function CartPage() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Your cart" what="Review your dishes, choose a delivery address and pay with Monnify." />
    </RoleScreen>
  );
}
