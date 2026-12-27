import { RoleScreen } from "@/components/auth/role-screen";
import { EarningsView } from "@/components/chef/earnings-view";
import { checkAccess } from "@/lib/auth/session";
import { getEarnings } from "@/lib/chef/server";

// Vendor · Earnings: the same ledger view as the chef's, with the Fruit & Blend commission.
export default function VendorEarningsPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <Earnings />
    </RoleScreen>
  );
}

async function Earnings() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const now = new Date();
  return <EarningsView earnings={await getEarnings(access.session.userId, now, "fruit_and_blend")} now={now} />;
}
