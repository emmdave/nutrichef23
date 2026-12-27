"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/** − 1 + control for cart lines and stock counts. Announces the new value politely. */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
  size = "sm",
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** What is being counted, e.g. "Jollof rice & grilled chicken". */
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const box = cn(
    "flex items-center justify-center border border-border bg-card text-ink outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40",
    size === "sm" ? "size-[30px] rounded-[10px]" : "size-[34px] rounded-[10px]",
  );
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <button type="button" className={box} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Remove one ${label}`}>
        <Minus className="size-3.5" aria-hidden />
      </button>
      <span aria-live="polite" className="min-w-4 text-center text-sm font-bold tabular-nums">
        <span className="sr-only">{label}, quantity </span>
        {value}
      </span>
      <button type="button" className={box} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Add one ${label}`}>
        <Plus className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
