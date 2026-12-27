import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { toneClasses, type Tone } from "./badge";

/** Rounded square behind a row icon (34px): mint/green by default, or a status tone. */
export function IconTile({
  children,
  tone = "success",
  size = "md",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        size === "sm" ? "size-[26px] rounded-full [&>svg]:size-3.5" : size === "lg" ? "size-11 rounded-button [&>svg]:size-5" : "size-[34px] rounded-[10px] [&>svg]:size-[18px]",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** White rounded box holding rows separated by thin lines (Profile, Account, Verification). */
export function ListGroup({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul aria-label={label} className={cn("divide-y divide-divider overflow-hidden rounded-card-lg border border-border bg-card", className)}>
      {children}
    </ul>
  );
}

type ListRowProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** An IconTile, Avatar or time column on the left. */
  leading?: ReactNode;
  /** Value or badge on the right: "Approved", "Mon–Sat, 10am–8pm", "+₦8,730". */
  trailing?: ReactNode;
  /** Makes the row a link and shows a chevron. */
  href?: string;
  /** Makes the row a button (no chevron unless `chevron`). */
  onClick?: () => void;
  chevron?: boolean;
  /** "danger" for Delete account / Log out style rows. */
  tone?: "default" | "danger";
  className?: string;
};

/**
 * One row inside a ListGroup, or on its own inside a Card (transactions, schedule, orders).
 * Renders an <li>; use ListRowContent if you need the row outside a list.
 */
export function ListRow(props: ListRowProps) {
  return (
    <li>
      <ListRowContent {...props} />
    </li>
  );
}

export function ListRowContent({ title, subtitle, leading, trailing, href, onClick, chevron, tone = "default", className }: ListRowProps) {
  const showChevron = chevron ?? Boolean(href);
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm font-semibold", tone === "danger" ? "text-danger" : "text-ink")}>{title}</span>
        {subtitle ? <span className="block truncate text-xs text-muted">{subtitle}</span> : null}
      </span>
      {trailing ? <span className="shrink-0 text-right text-[13px] text-muted">{trailing}</span> : null}
      {showChevron ? <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden /> : null}
    </>
  );
  const cls = cn("flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left", className);
  const interactive = "outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary";
  if (href)
    return (
      <Link href={href} className={cn(cls, interactive)}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cn(cls, interactive)}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

/** Money row in earnings lists: up/down arrow tile, title, when, signed amount. */
export function TransactionRow({
  title,
  subtitle,
  amount,
  direction,
  icon,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Already formatted, e.g. formatNaira(8730, { sign: true }). */
  amount: ReactNode;
  direction: "in" | "out";
  icon: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-t border-sunken py-3 first:border-t-0">
      <IconTile tone={direction === "in" ? "success" : "neutral"}>{icon}</IconTile>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">{title}</span>
        {subtitle ? <span className="block truncate text-xs text-muted">{subtitle}</span> : null}
      </span>
      <span className={cn("shrink-0 text-sm font-extrabold tabular-nums", direction === "in" ? "text-primary" : "text-ink")}>{amount}</span>
    </li>
  );
}
