import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, CircleAlert, Info, Leaf, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

const tones = {
  // Orange: "Health certificate expires in 12 days", "Pineapple is running low".
  attention: { box: "border-orange/25 bg-orange-soft", text: "text-attention-ink", Icon: CircleAlert },
  // Mint: tips ("Dishes with calories and a clear photo get more orders").
  tip: { box: "border-transparent bg-mint", text: "text-primary", Icon: Leaf },
  // Grey-blue: neutral information.
  info: { box: "border-transparent bg-info-soft", text: "text-info-ink", Icon: Info },
  // Red: failures and blocks.
  danger: { box: "border-danger/20 bg-danger-soft", text: "text-danger-ink", Icon: TriangleAlert },
} as const;

/** Inline message block with an icon. Give `href` to make the whole banner a link, or `action` for a button. */
export function Banner({
  tone = "attention",
  title,
  children,
  href,
  action,
  icon,
  role,
  className,
}: {
  tone?: keyof typeof tones;
  title?: ReactNode;
  children?: ReactNode;
  href?: string;
  action?: ReactNode;
  icon?: ReactNode;
  /** "alert" for errors that appear after an action; leave unset for static notes. */
  role?: "alert" | "status";
  className?: string;
}) {
  const t = tones[tone];
  const body = (
    <>
      <span className={cn("mt-px shrink-0 [&>svg]:size-[18px]", t.text)} aria-hidden>
        {icon ?? <t.Icon />}
      </span>
      <span className={cn("min-w-0 flex-1 text-[13px] leading-snug", t.text)}>
        {title ? <strong className="font-bold">{title} </strong> : null}
        {children}
      </span>
      {action ? <span className="shrink-0 self-center">{action}</span> : null}
      {href ? <ChevronRight className={cn("size-4 shrink-0 self-center", t.text)} aria-hidden /> : null}
    </>
  );
  const cls = cn("flex items-start gap-2.5 rounded-card border px-3.5 py-3", t.box, className);
  return href ? (
    <Link href={href} role={role} className={cn(cls, "outline-none focus-visible:ring-2 focus-visible:ring-primary")}>
      {body}
    </Link>
  ) : (
    <div role={role} className={cls}>
      {body}
    </div>
  );
}
