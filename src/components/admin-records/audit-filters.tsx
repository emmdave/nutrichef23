"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { AUDIT_ACTION_FILTERS, AUDIT_DAYS, AUDIT_WHO, auditQuery, type AuditFilters } from "@/lib/admin-records/core";
import { SearchField, SelectField } from "@/components/ui/field";

/** Search and the three filters. Filters apply as soon as they change; search on Enter. */
export function AuditFiltersBar({ filters, basePath }: { filters: AuditFilters; basePath: string }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);

  function go() {
    const data = new FormData(form.current!);
    const days = String(data.get("days") ?? "7");
    const next: AuditFilters = {
      q: String(data.get("q") ?? "").trim(),
      who: String(data.get("who") ?? "everyone") as AuditFilters["who"],
      action: String(data.get("action") ?? ""),
      days: days === "all" ? null : Number(days),
      page: 1,
    };
    router.push(`${basePath}${auditQuery(next)}`);
  }

  return (
    <form
      ref={form}
      role="search"
      className="grid gap-2.5 md:grid-cols-[1fr_auto_auto_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <SearchField label="Search the audit log" name="q" defaultValue={filters.q} placeholder="Search by person, order or record" />
      <SelectField label="Who" hideLabel name="who" defaultValue={filters.who} onChange={go} className="min-h-[52px] rounded-card text-sm">
        {AUDIT_WHO.map((w) => (
          <option key={w.value} value={w.value}>
            {w.label}
          </option>
        ))}
      </SelectField>
      <SelectField label="Action" hideLabel name="action" defaultValue={filters.action} onChange={go} className="min-h-[52px] rounded-card text-sm">
        {AUDIT_ACTION_FILTERS.map((a) => (
          <option key={a.value} value={a.value}>
            {a.label}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Time"
        hideLabel
        name="days"
        defaultValue={filters.days === null ? "all" : String(filters.days)}
        onChange={go}
        className="min-h-[52px] rounded-card text-sm"
      >
        {AUDIT_DAYS.map((d) => (
          <option key={d.value} value={d.value}>
            {d.label}
          </option>
        ))}
      </SelectField>
    </form>
  );
}
