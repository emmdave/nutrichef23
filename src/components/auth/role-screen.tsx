import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { checkAccess } from "@/lib/auth/session";
import { switchRole } from "@/lib/auth/actions";
import { APPLY_COPY, ROLE_INFO, isApplicableRole, type AdminSection, type AppRole } from "@/lib/roles";
import { EmptyState, buttonPrimary, buttonSecondary } from "@/components/ui/empty-state";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * Wrap every page of a role's app in this. It checks on the server that the signed-in person
 * holds the role (and, for admin, that their sub-role may open the section). If not, it shows an
 * empty state instead of the page; it never redirects a professional to the customer profile.
 * The page body only runs after the check passes.
 */
export function RoleScreen({
  role,
  adminSection,
  children,
}: {
  role: AppRole;
  adminSection?: AdminSection;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <Gate role={role} adminSection={adminSection}>
        {children}
      </Gate>
    </Suspense>
  );
}

async function Gate({ role, adminSection, children }: { role: AppRole; adminSection?: AdminSection; children: ReactNode }) {
  const access = await checkAccess(role, adminSection);
  if (access.ok) return children;

  if (access.reason === "admin-section") {
    return (
      <EmptyState Icon={Lock} title="This section isn't part of your admin role">
        Ask a super admin if you need access.
      </EmptyState>
    );
  }

  const applyRole = isApplicableRole(role) ? role : null;
  return (
    <div className="px-5 pt-10">
      <EmptyState
        Icon={Lock}
        title={`You don't have ${ROLE_INFO[role].label.toLowerCase()} access yet`}
        actions={
          <>
            {applyRole ? (
              <Link href={`/apply/${APPLY_COPY[applyRole].slug}`} className={buttonPrimary}>
                {APPLY_COPY[applyRole].title}
              </Link>
            ) : null}
            <form action={switchRole.bind(null, "customer")}>
              <SubmitButton className={buttonSecondary}>Go to the customer app</SubmitButton>
            </form>
          </>
        }
      >
        {applyRole
          ? "This app opens once your application is approved."
          : "Admin access is given by a NutriChef super admin."}
      </EmptyState>
    </div>
  );
}

export function ScreenSkeleton() {
  return (
    <div className="space-y-3 px-5 pt-8" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-40 animate-pulse rounded-input bg-border/60" />
      <div className="h-24 animate-pulse rounded-card bg-border/40" />
      <div className="h-24 animate-pulse rounded-card bg-border/40" />
    </div>
  );
}
