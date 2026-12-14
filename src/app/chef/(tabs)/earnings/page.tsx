import { RoleScreen } from "@/components/auth/role-screen";
import { EarningsView } from "@/components/chef/earnings-view";
import { checkAccess } from "@/lib/auth/session";
import { getEarnings } from "@/lib/chef/server";

// Chef · Earnings.
export default function ChefEarningsPage() {
  return (
    <RoleScreen role="chef">
      <Earnings />
    </RoleScreen>
  );
}

async function Earnings() {
  const access = await checkAccess("chef");
  if (!access.ok) return null;
  const now = new Date();
  return <EarningsView earnings={await getEarnings(access.session.userId, now)} now={now} />;
}
