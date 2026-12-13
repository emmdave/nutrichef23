import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="verification">
      <AdminComingSoon title="Verification" what="Chef, vendor, rider and dietitian applications to review." />
    </RoleScreen>
  );
}
