import { RoleScreen } from "@/components/auth/role-screen";
import { PayoutsView } from "@/components/admin-money/payouts-view";
import { checkAccess } from "@/lib/auth/session";
import { parsePayoutTab } from "@/lib/admin-money/core";
import { getPayoutStats, getPayouts } from "@/lib/admin-money/server";

// Admin · Payouts (finance). ?tab=waiting|on_hold|paid|failed.
export default function Page({ searchParams }: PageProps<"/admin/payouts">) {
  return (
    <RoleScreen role="admin" adminSection="payouts">
      <Payouts searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Payouts({ searchParams }: { searchParams: PageProps<"/admin/payouts">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("admin", "payouts")]);
  if (!access.ok) return null;
  const tab = parsePayoutTab(params.tab);
  const [rows, stats] = await Promise.all([getPayouts(tab), getPayoutStats()]);
  return <PayoutsView tab={tab} rows={rows} stats={stats} now={new Date()} />;
}
