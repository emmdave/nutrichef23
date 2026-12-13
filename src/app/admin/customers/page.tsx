import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="customers">
      <AdminComingSoon title="Customers" what="Customer accounts and support history." />
    </RoleScreen>
  );
}
