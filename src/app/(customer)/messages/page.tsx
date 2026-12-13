import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Messages" what="Chats with chefs, riders and your dietitian." />
    </RoleScreen>
  );
}
