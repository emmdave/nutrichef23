import { RoleScreen } from "@/components/auth/role-screen";
import { OverviewView } from "@/components/admin/overview-view";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { checkAccess } from "@/lib/auth/session";
import { periodFromParam, periodRange } from "@/lib/admin/core";
import { getOverviewStats, listAttention, listRecentActivity } from "@/lib/admin/server";
import { greeting, longDay } from "@/lib/dietitian/core";
import { canOpenAdminSection } from "@/lib/roles";

// Admin · Overview. Refreshes every minute so the attention list and riders online stay current.
export default function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  return (
    <RoleScreen role="admin" adminSection="overview">
      <Overview searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("admin", "overview")]);
  if (!access.ok) return null;
  const { session } = access;
  const now = new Date();
  const period = periodFromParam(params.period);
  const { from, to } = periodRange(period, now);
  const role = session.adminRole;
  const can = {
    orders: canOpenAdminSection(role, "orders"),
    verification: canOpenAdminSection(role, "verification"),
    payouts: canOpenAdminSection(role, "payouts"),
    // The report lists orders: for admins who can read them (operations, finance, support).
    export: role === "super_admin" || role === "operations" || role === "finance" || role === "support",
  };
  const [stats, attention, activity] = await Promise.all([
    getOverviewStats(from, to),
    can.orders ? listAttention(50) : Promise.resolve(null),
    listRecentActivity(5),
  ]);
  return (
    <>
      <LiveRefresh seconds={60} />
      <OverviewView
        greeting={greeting(now)}
        firstName={session.fullName?.trim().split(/\s+/)[0] ?? ""}
        dayLabel={longDay(now)}
        period={period}
        stats={stats}
        attention={attention}
        activity={activity}
        can={can}
        now={now}
      />
    </>
  );
}
