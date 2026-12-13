import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="chef">
      <ComingSoon eyebrow="Chef kitchen" title="Today" what="Open/closed switch, new orders to accept, and what is in the kitchen." />
    </RoleScreen>
  );
}
