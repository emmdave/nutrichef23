import { RoleScreen } from "@/components/auth/role-screen";
import { AdminComingSoon } from "@/components/ui/admin-coming-soon";

export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="payouts">
      <AdminComingSoon title="Payouts" what="Withdrawal requests and partner payouts." />
    </RoleScreen>
  );
}
