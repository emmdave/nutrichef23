import Link from "next/link";
import { Bike, ChefHat, ChevronRight, CupSoda, ShieldCheck, type LucideIcon } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { APPLICABLE_ROLES, APPLY_COPY, PROFESSIONAL_ROLES, type ApplicableRole } from "@/lib/roles";
import { RoleScreen } from "@/components/auth/role-screen";
import { RoleSwitcher } from "@/components/auth/role-switcher";
import { AccountCard } from "@/components/auth/account-card";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { PageHeader } from "@/components/ui/page-header";

export default function ProfilePage() {
  return (
    <RoleScreen role="customer">
      <Profile />
    </RoleScreen>
  );
}

const APPLY_ICONS: Record<ApplicableRole, LucideIcon> = {
  chef: ChefHat,
  fruit_and_blend: CupSoda,
  rider: Bike,
  dietitian: ShieldCheck,
};

const IN_PROGRESS = new Set(["submitted", "under_review", "more_information_required", "professional_verification_pending", "health_verification_pending"]);

async function Profile() {
  const session = await getSession();
  if (!session) return null;

  const supabase = await createClient();
  const { data: applications } = await supabase
    .from("role_applications")
    .select("role, status")
    .eq("user_id", session.userId);
  const statusByRole = new Map((applications ?? []).map((a) => [a.role, a.status]));

  const hasDashboards = PROFESSIONAL_ROLES.some((r) => session.roles.includes(r));
  const canApply = APPLICABLE_ROLES.filter((r) => !session.roles.includes(r));

  return (
    <>
      <PageHeader title="Profile" />
      <div className="space-y-6 px-5">
        <AccountCard session={session} />

        {hasDashboards ? (
          <Section title="Your dashboards">
            <RoleSwitcher session={session} current="customer" />
          </Section>
        ) : null}

        {canApply.length ? (
          <Section title="Work with NutriChef">
            <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
              {canApply.map((role) => {
                const Icon = APPLY_ICONS[role];
                const status = statusByRole.get(role);
                return (
                  <li key={role}>
                    <Link
                      href={`/apply/${APPLY_COPY[role].slug}`}
                      className="flex min-h-14 items-center gap-3 px-4 text-sm font-medium outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                    >
                      <span className="flex size-9 items-center justify-center rounded-input bg-orange-soft text-orange">
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <span className="flex-1">{APPLY_COPY[role].title}</span>
                      {status && IN_PROGRESS.has(status) ? (
                        <span className="rounded-full bg-orange-soft px-2 py-0.5 text-xs font-semibold text-orange">Under review</span>
                      ) : status === "draft" ? (
                        <span className="text-xs font-semibold text-muted">Draft</span>
                      ) : null}
                      <ChevronRight className="size-4 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}

        <SignOutButton />
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
