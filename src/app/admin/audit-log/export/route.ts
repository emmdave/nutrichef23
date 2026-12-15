import { checkAccess } from "@/lib/auth/session";
import { auditCsv, parseAuditFilters } from "@/lib/admin-records/core";
import { getAuditEntries } from "@/lib/admin-records/server";
import { createClient } from "@/lib/supabase/server";

const MAX_ROWS = 5000;

// CSV of the audit log with the screen's filters (up to 5,000 rows). The download itself is logged.
export async function GET(request: Request) {
  const access = await checkAccess("admin", "auditLog");
  if (!access.ok) return new Response("Not allowed", { status: 403 });
  const url = new URL(request.url);
  const filters = parseAuditFilters(Object.fromEntries(url.searchParams));
  const { entries } = await getAuditEntries({ ...filters, page: 1 }, MAX_ROWS);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_log_audit_export", {
    p_filters: { q: filters.q, who: filters.who, action: filters.action, days: filters.days },
    p_rows: entries.length,
  });
  if (error) {
    console.error("admin_log_audit_export", error.code);
    return new Response("Couldn't export the audit log. Please try again.", { status: 500 });
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(auditCsv(entries), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nutrichef-audit-log-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
