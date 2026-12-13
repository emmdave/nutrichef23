import { RoleScreen } from "@/components/auth/role-screen";
import { ProfessionalAccount } from "@/components/auth/professional-account";

export default function Page() {
  return (
    <RoleScreen role="dietitian">
      <ProfessionalAccount role="dietitian" />
    </RoleScreen>
  );
}
