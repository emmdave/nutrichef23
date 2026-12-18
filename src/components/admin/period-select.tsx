"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { PERIODS, type Period } from "@/lib/admin/core";

/** The Overview's "Today ▾" menu. Changing it reloads the page for that period (?period=). */
export function PeriodSelect({ value }: { value: Period }) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <label className="relative inline-flex">
      <span className="sr-only">Period</span>
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          if (e.target.value === "today") next.delete("period");
          else next.set("period", e.target.value);
          const qs = next.toString();
          router.push(qs ? `?${qs}` : "?");
        }}
        className="min-h-10 cursor-pointer appearance-none rounded-input border border-border bg-card py-2 pr-9 pl-4 text-[13px] font-bold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
      >
        {PERIODS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink" aria-hidden />
    </label>
  );
}
