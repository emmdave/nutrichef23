import Link from "next/link";
import { Users } from "lucide-react";
import { whenLabel, type PatientSummary } from "@/lib/dietitian/core";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/field";

/** Dietitian · Patients: everyone they've had a session with, upcoming first. */
export function PatientsView({ patients, query, now }: { patients: PatientSummary[]; query: string; now: Date }) {
  const q = query.trim().toLowerCase();
  const shown = q ? patients.filter((p) => p.name.toLowerCase().includes(q)) : patients;
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Patients</h1>
      {patients.length > 6 ? (
        <form action="/dietitian/patients" role="search">
          <SearchField name="q" defaultValue={query} label="Search patients" placeholder="Search by name" />
        </form>
      ) : null}
      {shown.length ? (
        <ul className="flex flex-col gap-2.5">
          {shown.map((p) => (
            <li key={p.id}>
              <Link
                href={`/dietitian/patients/${p.id}`}
                className="flex min-h-[64px] items-center gap-3 rounded-card-lg border border-border bg-card px-4 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Avatar name={p.name} tone="mint" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-ink">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.nextAt ? `Next: ${whenLabel(new Date(p.nextAt), now)}` : p.lastAt ? `Last seen ${whenLabel(new Date(p.lastAt), now)}` : "No sessions yet"}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {p.sessions} {p.sessions === 1 ? "session" : "sessions"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState Icon={Users} title={q ? "No one by that name" : "No patients yet"}>
          {q ? "Try another spelling." : "When someone books a consultation with you, they appear here with your private notes and meal plans."}
        </EmptyState>
      )}
    </main>
  );
}
