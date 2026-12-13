import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="dietitian">
      <ComingSoon eyebrow="Dietitian" title="Patients" what="Your patients, private notes and meal plans." />
    </RoleScreen>
  );
}
