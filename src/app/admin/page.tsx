import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="overview">
      <AdminComingSoon title="Overview" what="Orders today, sales, partners online, and what needs attention." />
    </RoleScreen>
  );
}
