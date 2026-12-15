import { RoleScreen } from "@/components/auth/role-screen";
import { AvailabilityForm } from "@/components/dietitian/availability-form";
import { NoPractice } from "@/components/dietitian/today-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { getPractice } from "@/lib/dietitian/server";

export default function AvailabilityPage() {
  return (
    <RoleScreen role="dietitian">
      <Availability />
    </RoleScreen>
  );
}

async function Availability() {
  const access = await checkAccess("dietitian");
  if (!access.ok) return null;
  const practice = await getPractice(access.session.userId);
  if (!practice) return <NoPractice />;
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/dietitian/calendar" title="Weekly availability" />
      <AvailabilityForm practice={practice} />
    </main>
  );
}
