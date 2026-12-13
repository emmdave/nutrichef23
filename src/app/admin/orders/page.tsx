import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="orders">
      <AdminComingSoon title="Orders & dispatch" what="Live orders, stuck orders and rider assignment." />
    </RoleScreen>
  );
}
