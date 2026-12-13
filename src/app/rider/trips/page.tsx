import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="rider">
      <ComingSoon eyebrow="Rider" title="Trips" what="Your past and current deliveries." />
    </RoleScreen>
  );
}
