import type { Metadata } from "next";
import { RoleScreen } from "@/components/auth/role-screen";
import { HealthForm } from "@/components/onboarding/health-form";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { firstParam } from "@/lib/marketplace/format";
import { getHealthProfile } from "@/lib/onboarding/server";

export const metadata: Metadata = { title: "Health goals · NutriChef" };

// Profile · Health goals: change what was picked during onboarding, plus optional body details.
// Private: only the customer can read this (no admin or dietitian).
export default function HealthGoalsPage({ searchParams }: PageProps<"/profile/health">) {
  return (
    <RoleScreen role="customer">
      <Body searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/profile/health">["searchParams"] }) {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const cleared = firstParam((await searchParams).cleared) === "1";
  const health = await getHealthProfile(access.session.userId);
  return (
    <main className="flex flex-1 flex-col pb-32">
      <TopBar title="Health goals" subtitle="Only you can see this" backHref="/profile" backLabel="Back to profile" />
      <HealthForm health={health} cleared={cleared} />
    </main>
  );
}
