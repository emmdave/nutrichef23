import { RoleScreen } from "@/components/auth/role-screen";
import { EarningsView } from "@/components/chef/earnings-view";
import { checkAccess } from "@/lib/auth/session";
import { getDietitianEarnings } from "@/lib/dietitian/server";

// Dietitian · Earnings: the chef ledger view, for consultations.
export default function DietitianEarningsPage() {
  return (
    <RoleScreen role="dietitian">
      <Earnings />
    </RoleScreen>
  );
}

async function Earnings() {
  const access = await checkAccess("dietitian");
  if (!access.ok) return null;
  return <EarningsView earnings={await getDietitianEarnings(access.session.userId)} now={new Date()} source="consultation" />;
}
