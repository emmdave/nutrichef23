"use client";

import Link from "next/link";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TabItem<V extends string> = { value: V; label: ReactNode; count?: number; href?: string };

/**
 * Grey track with a white "selected" segment: Chef Orders (New · Preparing · Ready · Done),
 * Products (Ingredients / Blends & bowls), Calendar (Day / Week / Month).
 * Give items an `href` to switch by URL (server-rendered lists); otherwise pass onChange.
 */
export function SegmentedControl<V extends string>({
  label,
  items,
  value,
  onChange,
  className,
}: {
  label: string;
  items: TabItem<V>[];
  value: V;
  onChange?: (value: V) => void;
  className?: string;
}) {
  const onKeyDown = useRovingKeys(items, onChange);
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn("flex gap-1 rounded-button bg-sunken p-1", className)}>
      {items.map((item) => {
        const selected = item.value === value;
        const cls = cn(
          "flex min-h-10 flex-1 items-center justify-center gap-1 rounded-input px-2 text-[13px] whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary",
          selected ? "bg-card font-bold text-ink shadow-[0_1px_2px_rgb(16_35_27/0.06)]" : "font-semibold text-muted hover:text-ink",
        );
        const body = (
          <>
            {item.label}
            {item.count !== undefined ? <span className="tabular-nums">· {item.count}</span> : null}
          </>
        );
        return item.href ? (
          <Link key={item.value} href={item.href} role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1} data-value={item.value} className={cls}>
            {body}
          </Link>
        ) : (
          <button key={item.value} type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1} data-value={item.value} onClick={() => onChange?.(item.value)} className={cls}>
            {body}
          </button>
        );
      })}
    </div>
  );
}

/** Text tabs with a green underline: storefront (Menu · About · Reviews), patient (Chat · Private notes · …). */
export function UnderlineTabs<V extends string>({
  label,
  items,
  value,
  onChange,
  className,
}: {
  label: string;
  items: TabItem<V>[];
  value: V;
  onChange?: (value: V) => void;
  className?: string;
}) {
  const onKeyDown = useRovingKeys(items, onChange);
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn("flex gap-5 overflow-x-auto border-b border-border [scrollbar-width:none]", className)}>
      {items.map((item) => {
        const selected = item.value === value;
        const cls = cn(
          "-mb-px shrink-0 border-b-2 pb-2.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:text-primary",
          selected ? "border-primary font-bold text-primary" : "border-transparent font-semibold text-muted hover:text-ink",
        );
        return item.href ? (
          <Link key={item.value} href={item.href} role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1} data-value={item.value} className={cls}>
            {item.label}
          </Link>
        ) : (
          <button key={item.value} type="button" role="tab" aria-selected={selected} tabIndex={selected ? 0 : -1} data-value={item.value} onClick={() => onChange?.(item.value)} className={cls}>
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

// Left/Right arrows move between tabs, as screen-reader users expect from a tab list.
function useRovingKeys<V extends string>(items: TabItem<V>[], onChange?: (value: V) => void) {
  return (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const index = tabs.findIndex((t) => t === document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const next = (index + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    const item = items[next];
    if (!item.href) onChange?.(item.value);
  };
}
