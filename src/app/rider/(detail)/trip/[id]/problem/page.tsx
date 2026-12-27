import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { ProblemForm } from "@/components/rider/problem-form";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { tripPhase } from "@/lib/rider/core";
import { getTrip } from "@/lib/rider/server";

// Rider · Report a problem on a trip.
export default function RiderProblemPage({ params }: PageProps<"/rider/trip/[id]/problem">) {
  return (
    <RoleScreen role="rider">
      <Problem params={params} />
    </RoleScreen>
  );
}

async function Problem({ params }: { params: PageProps<"/rider/trip/[id]/problem">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("rider")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const trip = await getTrip(access.session.userId, id);
  if (!trip) notFound();
  const phase = tripPhase(trip.status);
  if (phase !== "to_kitchen" && phase !== "to_customer") notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref={`/rider/trip/${trip.id}`} title="Report a problem" subtitle={`#${trip.orderNumber} · ${trip.kitchen.name}`} />
      <ProblemForm requestId={trip.id} phase={phase} />
    </main>
  );
}
