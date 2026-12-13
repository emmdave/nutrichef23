import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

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

export const buttonPrimary =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-input bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";
export const buttonSecondary =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-input border border-border bg-card px-4 text-sm font-semibold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";
