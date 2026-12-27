import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconLink } from "./button";

/**
 * Header of an inner screen: back button, title (and optional subtitle), actions on the right.
 * Checkout, Book a dietitian, Calendar, patient chat. Top-level tabs use PageHeader instead.
 */
export function TopBar({
  title,
  subtitle,
  backHref,
  backLabel = "Back",
  leading,
  actions,
  className,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Shown between the back button and the title (an Avatar on the patient chat). */
  leading?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex min-h-[76px] items-center gap-3 px-5 pt-4 pb-3", className)}>
      {backHref ? (
        <IconLink href={backHref} label={backLabel}>
          <ChevronLeft className="size-5" aria-hidden />
        </IconLink>
      ) : null}
      {leading}
      <div className="min-w-0 flex-1">
        {title ? <h1 className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">{title}</h1> : null}
        {subtitle ? <p className="truncate text-xs text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/**
 * Action bar fixed above the bottom edge: "View cart · ₦9,700", "Pay ₦11,200", "Book Mon 7 · 11:30 AM".
 * Sits above the bottom nav when the screen has one (withNav).
 */
export function BottomActionBar({ children, withNav = false, className }: { children: ReactNode; withNav?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "fixed inset-x-0 z-10 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-background/0 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
        withNav ? "bottom-[57px]" : "bottom-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
