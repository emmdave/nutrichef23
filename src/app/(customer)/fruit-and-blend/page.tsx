import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Fruit & Blend" what="Fresh fruit, smoothies and bowls from verified vendors." />
    </RoleScreen>
  );
}
