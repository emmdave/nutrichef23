import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="fruit_and_blend">
      <ComingSoon eyebrow="Fruit & Blend" title="Orders" what="Every order for your shop, by status." />
    </RoleScreen>
  );
}
