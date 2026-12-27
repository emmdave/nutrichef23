import { RoleScreen } from "@/components/auth/role-screen";
import { RiderEarningsView } from "@/components/rider/earnings-view";
import { checkAccess } from "@/lib/auth/session";
import { getRiderEarnings } from "@/lib/rider/server";

// Rider · Earnings. ?delivered=NC-1043 shows the "Delivered!" banner after finishing a trip.
export default function RiderEarningsPage({ searchParams }: PageProps<"/rider/earnings">) {
  return (
    <RoleScreen role="rider">
      <Earnings searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Earnings({ searchParams }: { searchParams: PageProps<"/rider/earnings">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("rider")]);
  if (!access.ok) return null;
  const now = new Date();
  const delivered = typeof params.delivered === "string" && /^[A-Za-z0-9-]{1,40}$/.test(params.delivered) ? params.delivered : null;
  return <RiderEarningsView earnings={await getRiderEarnings(access.session.userId, now)} now={now} delivered={delivered} />;
}
