import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="fruit_and_blend">
      <ComingSoon eyebrow="Fruit & Blend" title="Today" what="Open/closed switch and new orders to accept." />
    </RoleScreen>
  );
}
