import { RoleScreen } from "@/components/auth/role-screen";
import { RiderHomeView } from "@/components/rider/home-view";
import { RiderPulse } from "@/components/rider/rider-pulse";
import { checkAccess } from "@/lib/auth/session";
import { getRiderHome } from "@/lib/rider/server";

// Rider · Home. While online, the page checks in every few seconds so offers show up quickly.
export default function RiderHomePage({ searchParams }: PageProps<"/rider">) {
  return (
    <RoleScreen role="rider">
      <Home searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Home({ searchParams }: { searchParams: PageProps<"/rider">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("rider")]);
  if (!access.ok) return null;
  const now = new Date();
  const home = await getRiderHome(access.session.userId, now);
  const notice = params.handed_back === "1" ? "Delivery handed back. We've told support and are finding another rider." : null;
  return (
    <>
      {home.availability !== "offline" ? <RiderPulse seconds={8} /> : null}
      <RiderHomeView home={home} now={now} notice={notice} />
    </>
  );
}
