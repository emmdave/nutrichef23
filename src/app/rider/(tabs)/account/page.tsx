import { RoleScreen } from "@/components/auth/role-screen";
import { ProfessionalAccount } from "@/components/auth/professional-account";

export default function Page() {
  return (
    <RoleScreen role="rider">
      <ProfessionalAccount role="rider" />
    </RoleScreen>
  );
}
