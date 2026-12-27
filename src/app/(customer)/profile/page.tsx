import Link from "next/link";
import {
  Bell,
  Bike,
  CalendarCheck,
  CalendarDays,
  ChefHat,
  CupSoda,
  FileText,
  HeartPulse,
  ScanLine,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { APPLICABLE_ROLES, APPLY_COPY, PROFESSIONAL_ROLES, type ApplicableRole } from "@/lib/roles";
import { RoleScreen } from "@/components/auth/role-screen";
import { RoleSwitcher } from "@/components/auth/role-switcher";
import { AccountCard } from "@/components/auth/account-card";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { SectionLabel } from "@/components/ui/card";
import { IconTile, ListGroup, ListRow } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";

// Profile (canvas: "Profile (full scroll)"). Rows for screens that don't exist yet (saved addresses,
// payment methods, help) are left out until those screens are built.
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
    <main className="flex flex-1 flex-col pb-4">
      <PageHeader title="Profile" />
      <div className="flex flex-col gap-5 px-5">
        <AccountCard session={session} />

        {hasDashboards ? (
          <Section title="Your dashboards">
            <RoleSwitcher session={session} current="customer" />
          </Section>
        ) : null}

        <Section title="Account">
          <ListGroup>
            <ListRow href="/notifications" leading={<Tile Icon={Bell} />} title="Notifications" />
          </ListGroup>
        </Section>

        <Section title="My health">
          <ListGroup>
            <ListRow href="/profile/health" leading={<Tile Icon={HeartPulse} />} title="Health goals" subtitle="Goals and foods you avoid" />
            <ListRow href="/nutri/plan" leading={<Tile Icon={CalendarDays} />} title="Meal plan" />
            <ListRow href="/nutri/scan" leading={<Tile Icon={ScanLine} />} title="Calorie scans" />
            <ListRow href="/appointments" leading={<Tile Icon={CalendarCheck} />} title="Appointments" />
          </ListGroup>
        </Section>

        {canApply.length ? (
          <Section title="Work with NutriChef">
            <ListGroup>
              {canApply.map((role) => {
                const status = statusByRole.get(role);
                return (
                  <ListRow
                    key={role}
                    href={`/apply/${APPLY_COPY[role].slug}`}
                    leading={<Tile Icon={APPLY_ICONS[role]} tone="attention" />}
                    title={APPLY_COPY[role].title}
                    trailing={
                      status && IN_PROGRESS.has(status) ? (
                        <Badge tone="attention">Under review</Badge>
                      ) : status === "draft" ? (
                        <span className="text-xs font-semibold">Draft</span>
                      ) : undefined
                    }
                  />
                );
              })}
            </ListGroup>
          </Section>
        ) : null}

        <Section title="Support & legal">
          <ListGroup>
            <ListRow href="/legal/privacy" leading={<Tile Icon={FileText} tone="neutral" />} title="Privacy policy" />
            <ListRow href="/legal/terms" leading={<Tile Icon={FileText} tone="neutral" />} title="Terms of use" />
            <ListRow href="/legal/refunds" leading={<Tile Icon={FileText} tone="neutral" />} title="Refund policy" />
          </ListGroup>
        </Section>

        <div className="flex flex-col items-center gap-3">
          <div className="w-full">
            <SignOutButton />
          </div>
          <Link
            href="/profile/delete"
            className="rounded-sm px-2 py-1 text-sm font-semibold text-danger outline-none hover:underline focus-visible:ring-2 focus-visible:ring-danger"
          >
            Delete account
          </Link>
        </div>
      </div>
    </main>
  );
}

function Tile({ Icon, tone }: { Icon: LucideIcon; tone?: "attention" | "neutral" }) {
  return (
    <IconTile tone={tone}>
      <Icon />
    </IconTile>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      {children}
    </section>
  );
}
