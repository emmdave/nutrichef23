import { RoleScreen } from "@/components/auth/role-screen";
import { NutriHeader } from "@/components/nutri/parts";
import { ScanView } from "@/components/nutri/scan-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { firstParam } from "@/lib/marketplace/format";
import { loadNutriBasics } from "@/lib/nutri/basics";
import { getScan, listScans, loggedToday } from "@/lib/nutri/server";

// Customer · Calorie scan (canvas: Nutri food photo scan). ?id= shows one scan; without it, the
// newest. Photos are not stored.
export default function ScanPage({ searchParams }: PageProps<"/nutri/scan">) {
  return (
    <RoleScreen role="customer">
      <Scan searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Scan({ searchParams }: { searchParams: PageProps<"/nutri/scan">["searchParams"] }) {
  const [query, access] = await Promise.all([searchParams, checkAccess("customer")]);
  if (!access.ok) return null;
  const userId = access.session.userId;
  const id = firstParam(query.id);
  const [basics, recent, picked] = await Promise.all([
    loadNutriBasics(userId),
    listScans(userId),
    id && isUuid(id) ? getScan(userId, id) : Promise.resolve(null),
  ]);
  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <NutriHeader subtitle="Calorie scan" backHref="/nutri" />
      <ScanView
        scan={picked}
        recent={recent}
        loggedToday={loggedToday(recent, new Date())}
        target={basics.target}
        turnsLine={basics.turnsLine}
        canAsk={basics.canAsk}
      />
    </main>
  );
}
