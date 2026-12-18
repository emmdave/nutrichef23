import type { Metadata } from "next";
import { RoleScreen } from "@/components/auth/role-screen";
import { RoleChoice } from "@/components/onboarding/role-choice";
import { safeNextPath } from "@/lib/auth/redirects";
import { firstParam } from "@/lib/marketplace/format";

export const metadata: Metadata = { title: "Welcome · NutriChef" };

// Onboarding step 1 (canvas: "Choose how you'll use NutriChef"). New customers land here after sign-up.
export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <RoleScreen role="customer">
      <Body searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const next = safeNextPath(firstParam((await searchParams).next));
  return <RoleChoice next={next} />;
}
