import { cn } from "@/lib/cn";

/**
 * Thin level bar: stock left (Products & stock), prep progress on an order card.
 * Tone follows the level unless set: under 25% turns orange.
 */
export function ProgressBar({
  value,
  max = 100,
  label,
  tone,
  className,
}: {
  value: number;
  max?: number;
  /** Read by screen readers, e.g. "Pineapple stock". */
  label: string;
  tone?: "primary" | "orange" | "danger";
  className?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  const t = tone ?? (pct === 0 ? "danger" : pct < 25 ? "orange" : "primary");
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("h-2 overflow-hidden rounded-[4px] bg-sunken", className)}
    >
      <span
        className={cn("block h-full rounded-[4px] transition-[width]", t === "primary" ? "bg-primary" : t === "orange" ? "bg-orange" : "bg-danger")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Segmented steps along the top of onboarding and the rider trip ("step 2 of 3"). */
export function StepBars({
  total,
  current,
  labels,
  className,
}: {
  total: number;
  /** 1-based step the person is on. Steps before it are done. */
  current: number;
  labels?: string[];
  className?: string;
}) {
  return (
    <ol aria-label={`Step ${current} of ${total}`} className={cn("flex gap-2", className)}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className="flex flex-1 flex-col gap-1.5 text-[11px] font-bold text-muted">
          <span aria-hidden className={cn("h-[5px] rounded-[3px]", i < current ? "bg-primary" : "bg-border")} />
          {labels?.[i] ? <span className={cn(i + 1 === current && "text-ink")}>{labels[i]}</span> : null}
        </li>
      ))}
    </ol>
  );
}
