import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Notifications" what="Updates on your orders, bookings and payments." />
    </RoleScreen>
  );
}
