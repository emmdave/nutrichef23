import { Suspense, type ReactNode } from "react";
import { Leaf } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getNavCounts } from "@/lib/admin/server";
import { canOpenAdminSection } from "@/lib/roles";
import { RoleSwitcher } from "@/components/auth/role-switcher";
import { AdminNav } from "./admin-nav";
import { ADMIN_SECTION_KEYS } from "./nav-config";

/** Desktop admin frame: dark green sidebar (top bar on small screens). */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="bg-forest text-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col">
        <div className="flex items-center gap-3 px-5 pt-5 pb-3 lg:pt-6 lg:pb-6">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-bright-green text-forest">
            <Leaf className="size-4" aria-hidden />
          </span>
          <span className="text-base font-bold">NutriChef Admin</span>
        </div>
        <nav aria-label="Admin" className="px-3 pb-3 lg:flex-1">
          <Suspense fallback={<div className="h-11" />}>
            <AllowedSections />
          </Suspense>
        </nav>
        <div className="hidden border-t border-white/10 p-3 lg:block">
          <Suspense fallback={null}>
            <AdminSwitcher />
          </Suspense>
        </div>
      </aside>
      <div className="flex-1 lg:pl-60">
        <div className="mx-auto w-full max-w-6xl px-5 py-6 lg:px-8 lg:py-8">{children}</div>
      </div>
    </div>
  );
}

async function AllowedSections() {
  const session = await getSession();
  const sections = ADMIN_SECTION_KEYS.filter((key) => canOpenAdminSection(session?.adminRole ?? null, key));
  // Badges: orders needing a person now, and applications + renewals waiting for a reviewer.
  const counts = sections.length ? await getNavCounts() : { orders: 0, verification: 0 };
  return <AdminNav sections={sections} counts={{ orders: counts.orders, verification: counts.verification }} />;
}

async function AdminSwitcher() {
  const session = await getSession();
  if (!session) return null;
  return <RoleSwitcher session={session} current="admin" tone="dark" />;
}
