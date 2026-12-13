import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="dietitian">
      <ComingSoon eyebrow="Dietitian" title="Today" what="Today's consultations and patient messages." />
    </RoleScreen>
  );
}
