import { RoleScreen } from "@/components/auth/role-screen";
import { TripsView } from "@/components/rider/trips-view";
import { checkAccess } from "@/lib/auth/session";
import { listTrips } from "@/lib/rider/server";

// Rider · Trips.
export default function RiderTripsPage() {
  return (
    <RoleScreen role="rider">
      <Trips />
    </RoleScreen>
  );
}

async function Trips() {
  const access = await checkAccess("rider");
  if (!access.ok) return null;
  return <TripsView trips={await listTrips(access.session.userId)} now={new Date()} />;
}
