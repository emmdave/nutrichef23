import { RoleScreen } from "@/components/auth/role-screen";
import { DietitiansView } from "@/components/customer/dietitians-view";
import { checkAccess } from "@/lib/auth/session";
import { goalBySlug } from "@/lib/consultations/core";
import { listDietitians } from "@/lib/consultations/server";
import { firstParam } from "@/lib/marketplace/format";

// "Book a dietitian" (canvas), step one: verified, licensed dietitians, filtered by goal.
export default function DietitiansPage({ searchParams }: PageProps<"/dietitians">) {
  return (
    <RoleScreen role="customer">
      <Dietitians searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Dietitians({ searchParams }: { searchParams: PageProps<"/dietitians">["searchParams"] }) {
  const [query, access] = await Promise.all([searchParams, checkAccess("customer")]);
  if (!access.ok) return null;
  const goal = goalBySlug(firstParam(query.goal))?.slug ?? null;
  return <DietitiansView dietitians={await listDietitians({ goal })} goal={goal} />;
}
