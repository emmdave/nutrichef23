import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { RiderPulse } from "@/components/rider/rider-pulse";
import { TripView } from "@/components/rider/trip-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { tripPhase } from "@/lib/rider/core";
import { getTrip } from "@/lib/rider/server";

// Rider · Active trip. While it's moving, the rider's position is shared every few seconds.
export default function RiderTripPage({ params, searchParams }: PageProps<"/rider/trip/[id]">) {
  return (
    <RoleScreen role="rider">
      <Trip params={params} searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Trip({ params, searchParams }: Pick<PageProps<"/rider/trip/[id]">, "params" | "searchParams">) {
  const [{ id }, query, access] = await Promise.all([params, searchParams, checkAccess("rider")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const trip = await getTrip(access.session.userId, id);
  if (!trip) notFound();
  const phase = tripPhase(trip.status);
  const moving = phase === "to_kitchen" || phase === "to_customer";
  return (
    <>
      {moving ? <RiderPulse seconds={10} /> : <TopBar backHref="/rider/trips" title={`#${trip.orderNumber}`} />}
      <TripView trip={trip} reported={query.reported === "1"} />
    </>
  );
}
