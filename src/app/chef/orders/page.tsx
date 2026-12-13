import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="chef">
      <ComingSoon eyebrow="Chef kitchen" title="Orders" what="Every order for your kitchen, by status." />
    </RoleScreen>
  );
}
