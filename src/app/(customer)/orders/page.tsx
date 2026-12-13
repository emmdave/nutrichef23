import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Orders" what="Your current and past orders." />
    </RoleScreen>
  );
}
