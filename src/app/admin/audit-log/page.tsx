import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="auditLog">
      <AdminComingSoon title="Audit log" what="Every admin action, who did it and when." />
    </RoleScreen>
  );
}
