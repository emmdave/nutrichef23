import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="rider">
      <ComingSoon eyebrow="Rider" title="Home" what="Go online, see delivery offers and your active trip." />
    </RoleScreen>
  );
}
