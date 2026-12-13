import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Explore" what="Browse chefs, dishes, Fruit & Blend and dietitians." />
    </RoleScreen>
  );
}
