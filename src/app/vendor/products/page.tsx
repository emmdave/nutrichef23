import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="fruit_and_blend">
      <ComingSoon eyebrow="Fruit & Blend" title="Products & stock" what="Your blends, fruit packs and ingredient stock." />
    </RoleScreen>
  );
}
