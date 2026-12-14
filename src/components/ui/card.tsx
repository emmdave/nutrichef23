import type { HTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** "md" 16px radius (stats, small rows); "lg" 18px (most cards). */
  radius?: "md" | "lg";
  padding?: "none" | "sm" | "md" | "lg";
  /** Orange outline for something that needs action now (new order). */
  tone?: "default" | "attention" | "selected";
  as?: "div" | "section" | "article";
};

const pads = { none: "", sm: "px-3.5 py-3", md: "p-3.5", lg: "p-[18px]" };

/** White surface with a soft border. The base of almost every block on every screen. */
export function Card({ radius = "lg", padding = "md", tone = "default", as: Tag = "div", className, ...rest }: CardProps) {
  return (
    <Tag
      className={cn(
        "bg-card",
        radius === "lg" ? "rounded-card-lg" : "rounded-card",
        tone === "attention" ? "border-[1.5px] border-orange" : tone === "selected" ? "border-2 border-primary" : "border border-border",
        pads[padding],
        className,
      )}
      {...rest}
    />
  );
}

/** Small caps label above a group: "YOUR ORDER", "ACCOUNT", "VERIFICATION". */
export function SectionLabel({ children, className, as: Tag = "h2" }: { children: ReactNode; className?: string; as?: "h2" | "h3" | "p" }) {
  return <Tag className={cn("mx-1 text-xs font-bold tracking-[0.06em] text-muted uppercase", className)}>{children}</Tag>;
}

/** Section title with an optional link on the right: "Top chefs near you · See all". */
export function SectionHeader({
  title,
  action,
  className,
  as: Tag = "h2",
}: {
  title: ReactNode;
  action?: { label: string; href: string };
  className?: string;
  as?: "h2" | "h3";
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", className)}>
      <Tag className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">{title}</Tag>
      {action ? (
        <Link href={action.href} className="rounded-sm text-[13px] font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

/**
 * Deep green feature card: "Talk to a verified dietitian", rider "Looking for deliveries",
 * dietitian "Next session". Put a white or accent button inside.
 */
export function HeroCard({
  eyebrow,
  title,
  children,
  actions,
  aside,
  tone = "green",
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Decoration on the right (an icon in a circle). Hidden from screen readers. */
  aside?: ReactNode;
  /** "green" = primary; "dark" = near-black earnings card. */
  tone?: "green" | "dark";
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-hero p-5 text-white",
        tone === "green" ? "bg-primary" : "bg-[#0f231a]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {eyebrow ? <p className="text-[11px] font-bold tracking-[0.08em] text-hero-muted uppercase">{eyebrow}</p> : null}
        <h2 className="text-[19px] leading-tight font-extrabold">{title}</h2>
        {children ? <div className="text-[13px] leading-relaxed text-[#dcefe4]">{children}</div> : null}
        {actions ? <div className="mt-1 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {aside ? (
        <div aria-hidden className="flex size-[92px] shrink-0 items-center justify-center rounded-full bg-[#1e7350] text-hero-muted">
          {aside}
        </div>
      ) : null}
    </section>
  );
}
