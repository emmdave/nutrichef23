import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Small number tile in a 3-across row: "₦48,600 · Earned today", "4.9 · Rating". */
export function StatCard({ value, label, className }: { value: ReactNode; label: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-card border border-border bg-card px-3.5 py-3", className)}>
      <span className="truncate text-xl font-extrabold tracking-[-0.01em] tabular-nums text-ink">{value}</span>
      <span className="text-xs font-semibold text-muted">{label}</span>
    </div>
  );
}

/** Row of StatCards, three across on phones. */
export function StatRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-3 gap-2.5", className)}>{children}</div>;
}

/** Admin KPI card: label on top, big number below. `tone="danger"` for "Failed transfers". */
export function KpiCard({
  label,
  value,
  note,
  tone = "default",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tone?: "default" | "danger";
  className?: string;
}) {
  return (
    <div className={cn("rounded-card-lg border bg-card p-[18px]", tone === "danger" ? "border-danger/30" : "border-border", className)}>
      <p className="text-[13px] font-semibold text-muted">{label}</p>
      <p className={cn("mt-1.5 text-[26px] font-extrabold tracking-[-0.02em] tabular-nums", tone === "danger" ? "text-danger" : "text-ink")}>{value}</p>
      {note ? <p className="mt-1 text-xs text-muted">{note}</p> : null}
    </div>
  );
}

/** Stats on the dark earnings card: "[0] Trips this week · [0] km Distance". Use inside HeroCard tone="dark". */
export function InlineStat({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-[17px] font-extrabold tabular-nums">{value}</span>
      <span className="text-[11px] font-semibold text-white/70">{label}</span>
    </div>
  );
}
