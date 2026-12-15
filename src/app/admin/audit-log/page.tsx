import { RoleScreen } from "@/components/auth/role-screen";
import { AuditView } from "@/components/admin-records/audit-view";
import { checkAccess } from "@/lib/auth/session";
import { parseAuditFilters } from "@/lib/admin-records/core";
import { getAuditEntries } from "@/lib/admin-records/server";

// Admin · Audit log. ?q=&who=everyone|admins|system&action=withdrawal.&days=7|all&page=2
export default function Page({ searchParams }: PageProps<"/admin/audit-log">) {
  return (
    <RoleScreen role="admin" adminSection="auditLog">
      <AuditLog searchParams={searchParams} />
    </RoleScreen>
  );
}

async function AuditLog({ searchParams }: { searchParams: PageProps<"/admin/audit-log">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("admin", "auditLog")]);
  if (!access.ok) return null;
  const filters = parseAuditFilters(params);
  const { entries, total } = await getAuditEntries(filters);
  return <AuditView entries={entries} total={total} filters={filters} now={new Date()} />;
}
