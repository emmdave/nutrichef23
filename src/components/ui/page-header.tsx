import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <header className="px-5 pt-8 pb-5">
      {eyebrow ? <p className="text-sm font-medium text-muted">{eyebrow}</p> : null}
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
    </header>
  );
}
