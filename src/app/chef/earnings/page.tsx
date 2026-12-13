import { RoleScreen } from "@/components/auth/role-screen";
import { ComingSoon } from "@/components/ui/coming-soon";

export default function Page() {
  return (
    <RoleScreen role="chef">
      <ComingSoon eyebrow="Chef kitchen" title="Earnings" what="What you have earned and your payouts." />
    </RoleScreen>
  );
}
