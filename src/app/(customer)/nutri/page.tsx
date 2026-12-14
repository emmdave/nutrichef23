import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Nutri" what="Your AI nutrition assistant: calorie scan, meal plans and quick answers." />
    </RoleScreen>
  );
}
