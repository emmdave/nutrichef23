import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const chipBase =
  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

/**
 * Filter chip: "Weight loss", "Rice dishes", "Popular". Selected chips turn solid.
 * `selectedTone` "dark" matches the menu / shop filters; "primary" matches goal pickers and admin tabs.
 */
export function chipClasses({
  selected = false,
  selectedTone = "primary",
  size = "md",
  className,
}: {
  selected?: boolean;
  selectedTone?: "primary" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
} = {}) {
  return cn(
    chipBase,
    size === "sm" ? "h-[30px] px-3 text-xs" : size === "lg" ? "h-10" : "h-9",
    selected
      ? selectedTone === "dark"
        ? "border-ink bg-ink text-white"
        : "border-primary bg-primary text-white"
      : "border-border bg-card text-ink hover:bg-background",
    className,
  );
}

type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
  selectedTone?: "primary" | "dark";
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
};

/** A toggle chip. Sends aria-pressed so screen readers hear "selected". */
export function Chip({ selected = false, selectedTone, size, icon, className, children, type = "button", ...rest }: ChipProps) {
  return (
    <button type={type} aria-pressed={selected} className={chipClasses({ selected, selectedTone, size, className })} {...rest}>
      {icon}
      {children}
    </button>
  );
}

/** A filter chip that navigates (e.g. ?category=soups), for server-rendered filters. */
export function ChipLink({
  href,
  selected = false,
  selectedTone,
  size,
  className,
  children,
}: {
  href: string;
  selected?: boolean;
  selectedTone?: "primary" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} aria-current={selected ? "true" : undefined} className={chipClasses({ selected, selectedTone, size, className })}>
      {children}
    </Link>
  );
}

/** Horizontal, scrollable row of chips that bleeds to the screen edge. */
export function ChipRow({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cn("-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]", className)}>
      {children}
    </div>
  );
}

/** Quick-action pill with an icon (44px): "Calorie scan", "Meal plan", "Track order". */
export function ActionPill({ href, icon, children, className }: { href: string; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-[13px] font-semibold whitespace-nowrap text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary [&>svg]:size-[18px] [&>svg]:text-primary",
        className,
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

/** Square tile with a label under it: Home's "Meals / Chefs / Fruit & Blend / Dietitians". */
export function ServiceTile({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col items-center gap-2 rounded-card text-center text-xs font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex size-[60px] items-center justify-center rounded-card-lg border border-border bg-card text-primary transition-colors group-hover:bg-mint [&>svg]:size-6">
        {icon}
      </span>
      {label}
    </Link>
  );
}
