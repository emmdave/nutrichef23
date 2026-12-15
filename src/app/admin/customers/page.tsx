import { RoleScreen } from "@/components/auth/role-screen";
import { CustomersView } from "@/components/admin-records/customers-view";
import { checkAccess } from "@/lib/auth/session";
import { parseCustomerParams } from "@/lib/admin-records/core";
import { getCustomerDetail, getCustomerStats, getCustomers } from "@/lib/admin-records/server";

// Admin · Customers (operations, support). ?q=search&page=2&id=<customer> opens the side panel.
export default function Page({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <RoleScreen role="admin" adminSection="customers">
      <Customers searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Customers({ searchParams }: { searchParams: PageProps<"/admin/customers">["searchParams"] }) {
  const [raw, access] = await Promise.all([searchParams, checkAccess("admin", "customers")]);
  if (!access.ok) return null;
  const params = parseCustomerParams(raw);
  const [{ customers, total }, stats, detail] = await Promise.all([
    getCustomers(params.q, params.page),
    getCustomerStats(),
    params.id ? getCustomerDetail(params.id) : Promise.resolve(null),
  ]);
  // Suspending is for operations (and owners); support can look but not suspend.
  const role = access.session.adminRole;
  const canSuspend = role === "super_admin" || role === "operations";
  return <CustomersView customers={customers} total={total} stats={stats} params={params} detail={detail} canSuspend={canSuspend} now={new Date()} />;
}
