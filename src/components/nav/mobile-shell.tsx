import type { ReactNode } from "react";
import { BottomNav } from "./bottom-nav";
import type { MobileApp } from "./nav-config";

/** Phone-width app frame with the role's bottom navigation. */
export function MobileShell({ app, children }: { app: MobileApp; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      {children}
      <BottomNav app={app} />
    </div>
  );
}
