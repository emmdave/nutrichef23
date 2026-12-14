import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="customer">
      <ComingSoon title="Dietitians" what="Find a verified dietitian and book a chat, voice or video session." />
    </RoleScreen>
  );
}
