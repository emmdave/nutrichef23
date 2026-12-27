import { getSession } from "@/lib/auth/session";
import { ROLE_INFO, type AppRole } from "@/lib/roles";
import { PageHeader } from "@/components/ui/page-header";
import { AccountCard } from "./account-card";
import { RoleSwitcher } from "./role-switcher";
import { SignOutButton } from "./sign-out-button";

/** Account tab shared by the chef, vendor, rider and dietitian apps. Render inside RoleScreen. */
export async function ProfessionalAccount({ role }: { role: AppRole }) {
  const session = await getSession();
  if (!session) return null;
  return (
    <>
      <PageHeader eyebrow={ROLE_INFO[role].label} title="Account" />
      <div className="space-y-6 px-5">
        <AccountCard session={session} />
        <section aria-labelledby="switch-heading">
          <h2 id="switch-heading" className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">
            Your apps
          </h2>
          <RoleSwitcher session={session} current={role} />
        </section>
        <SignOutButton />
      </div>
    </>
  );
}
