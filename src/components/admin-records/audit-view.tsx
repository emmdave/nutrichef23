import Link from "next/link";
import { Download, ScrollText } from "lucide-react";
import {
  AUDIT_PAGE_SIZE,
  adminWhen,
  auditAction,
  auditDetails,
  auditQuery,
  auditRecord,
  auditWho,
  type AuditEntry,
  type AuditFilters,
} from "@/lib/admin-records/core";
import { AdminHeader } from "@/components/admin/admin-header";
import { AuditFiltersBar } from "./audit-filters";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";

/** Admin · Audit log. Read-only list of sensitive actions by admins and the system. */
export function AuditView({
  entries,
  total,
  filters,
  now,
  basePath = "/admin/audit-log",
}: {
  entries: AuditEntry[];
  total: number;
  filters: AuditFilters;
  now: Date;
  basePath?: string;
}) {
  const from = total ? (filters.page - 1) * AUDIT_PAGE_SIZE + 1 : 0;
  const to = (filters.page - 1) * AUDIT_PAGE_SIZE + entries.length;
  const hasPrev = filters.page > 1;
  const hasNext = to < total;
  const exportHref = `/admin/audit-log/export${auditQuery({ ...filters, page: 1 })}`;

  return (
    <>
      <AdminHeader
        title="Audit log"
        subtitle="Every sensitive action by admins and the system. Entries can't be edited or deleted."
        actions={
          total ? (
            <a href={exportHref} className={buttonClasses({ variant: "secondary", size: "md" })} download>
              <Download className="size-4" aria-hidden />
              Export CSV
            </a>
          ) : (
            <span className={buttonClasses({ variant: "secondary", size: "md", className: "pointer-events-none opacity-60" })} aria-disabled="true">
              <Download className="size-4" aria-hidden />
              Export CSV
            </span>
          )
        }
      />

      <AuditFiltersBar filters={filters} basePath={basePath} />

      <section className="mt-4 overflow-hidden rounded-card-lg border border-border bg-card">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <ScrollText className="size-6 text-muted" aria-hidden />
            <p className="mt-3 text-sm font-bold text-ink">No entries match</p>
            <p className="mt-1 text-sm text-muted">Try a longer time range or clear the search.</p>
            {filters.q || filters.action || filters.who !== "everyone" || filters.days !== 7 ? (
              <Link href={basePath} className={buttonClasses({ variant: "secondary", size: "md", className: "mt-4" })}>
                Clear filters
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <DataTable label="Audit log entries">
              <thead>
                <tr>
                  <Th>Time</Th>
                  <Th>Who</Th>
                  <Th>Action</Th>
                  <Th>Record</Th>
                  <Th>Details</Th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const action = auditAction(e.action);
                  return (
                    <Tr key={e.id}>
                      <Td className="align-top text-muted">
                        <time dateTime={e.at}>{adminWhen(new Date(e.at), now)}</time>
                      </Td>
                      <Td className="align-top font-bold" title={e.actorEmail ?? undefined}>
                        {auditWho(e)}
                      </Td>
                      <Td className="align-top">
                        <Badge tone={action.tone}>{action.label}</Badge>
                      </Td>
                      <Td className="max-w-[260px] align-top whitespace-normal">{auditRecord(e)}</Td>
                      <Td className="max-w-[360px] align-top whitespace-normal text-muted">{auditDetails(e) || "—"}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </DataTable>
            <div className="flex items-center justify-between gap-3 border-t border-divider px-4 py-3">
              <p className="text-[13px] text-muted">
                Showing {from}–{to} of {total.toLocaleString("en-NG")} entries
              </p>
              <div className="flex gap-2">
                <PageLink href={hasPrev ? `${basePath}${auditQuery(filters, { page: filters.page - 1 })}` : null}>Previous</PageLink>
                <PageLink href={hasNext ? `${basePath}${auditQuery(filters, { page: filters.page + 1 })}` : null}>Next</PageLink>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function PageLink({ href, children }: { href: string | null; children: string }) {
  const cls = buttonClasses({ variant: "secondary", size: "sm" });
  return href ? (
    <Link href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <span className={`${cls} pointer-events-none opacity-50`} aria-disabled="true">
      {children}
    </span>
  );
}
