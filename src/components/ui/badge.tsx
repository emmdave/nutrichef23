import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "success" | "warning" | "attention" | "danger" | "info" | "neutral" | "dark";

/** Background + text colour for each status tone, shared by Badge, Banner and IconTile. */
export const toneClasses: Record<Tone, string> = {
  success: "bg-success-soft text-success-ink", // Approved, On the way, Ready
  warning: "bg-warning-soft text-warning-ink", // Preparing, waiting
  attention: "bg-attention-soft text-attention-ink", // Needs a look: Awaiting chef, Customer report
  danger: "bg-danger-soft text-danger-ink", // No rider, Refunded, Suspended
  info: "bg-info-soft text-info-ink", // Viewed document
  neutral: "bg-neutral-soft text-ink", // Reassigned, 4 offers sent
  dark: "bg-ink text-white",
};

/** Rounded status pill: "Preparing · 12 min left", "Approved", "No rider found". */
export function Badge({
  tone = "neutral",
  dot = false,
  icon,
  className,
  children,
}: {
  tone?: Tone;
  /** A small dot before the text, for live states ("Open", "Online"). */
  dot?: boolean;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold whitespace-nowrap",
        toneClasses[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {icon}
      {children}
    </span>
  );
}

/** Square-ish label for facts on an item: "620 kcal", "Oldest". */
export function Tag({ tone = "success", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-[22px] shrink-0 items-center rounded-[6px] px-2 text-[11px] font-bold whitespace-nowrap", toneClasses[tone], className)}>
      {children}
    </span>
  );
}

/** Number bubble on an icon or nav item (cart count, admin queue count). Says the count to screen readers via `label`. */
export function CountBadge({
  count,
  label,
  tone = "primary",
  className,
}: {
  count: number;
  label?: string;
  tone?: "primary" | "orange";
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white",
        tone === "primary" ? "bg-primary" : "bg-orange",
        className,
      )}
    >
      <span aria-hidden>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{label ?? `${count}`}</span>
    </span>
  );
}

/** Orange dot for "something new" on an icon (notifications). */
export function NotifyDot({ className, label = "New" }: { className?: string; label?: string }) {
  return (
    <span className={cn("absolute size-2 rounded-full border-2 border-card bg-orange box-content", className)}>
      <span className="sr-only">{label}</span>
    </span>
  );
}
