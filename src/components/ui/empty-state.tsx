import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { buttonClasses } from "./button";

export function EmptyState({
  Icon,
  title,
  children,
  actions,
}: {
  Icon: LucideIcon;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-border bg-card px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-mint text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-base font-bold">{title}</h2>
      {children ? <div className="mt-1 max-w-xs text-sm text-muted">{children}</div> : null}
      {actions ? <div className="mt-5 flex w-full max-w-xs flex-col gap-2">{actions}</div> : null}
    </div>
  );
}

// Kept for existing callers; new code should use buttonClasses / ButtonLink from ./button.
export const buttonPrimary = buttonClasses({ variant: "primary", block: true });
export const buttonSecondary = buttonClasses({ variant: "secondary", block: true });
