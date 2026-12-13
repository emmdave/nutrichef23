import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="dietitian">
      <ComingSoon eyebrow="Dietitian" title="Earnings" what="Consultation earnings and payouts." />
    </RoleScreen>
  );
}
