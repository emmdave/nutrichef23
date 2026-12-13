import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="settings">
      <AdminComingSoon title="Fees & settings" what="Commissions, delivery and service fees, and app settings." />
    </RoleScreen>
  );
}
