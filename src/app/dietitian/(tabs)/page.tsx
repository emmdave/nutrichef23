import { RoleScreen } from "@/components/auth/role-screen";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { DietitianTodayView, NoPractice } from "@/components/dietitian/today-view";
import { checkAccess } from "@/lib/auth/session";
import { getPractice, getWeekEarned, listSessions } from "@/lib/dietitian/server";

// Dietitian · Today. Refreshes every minute so the next session's countdown stays right.
export default function DietitianTodayPage() {
  return (
    <RoleScreen role="dietitian">
      <Today />
    </RoleScreen>
  );
}

async function Today() {
  const access = await checkAccess("dietitian");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const now = new Date();
  const practice = await getPractice(userId);
  if (!practice) return <NoPractice />;
  const [sessions, weekEarned] = await Promise.all([listSessions(userId), getWeekEarned(userId, now)]);
  return (
    <>
      <LiveRefresh seconds={60} />
      <DietitianTodayView practice={practice} sessions={sessions} weekEarned={weekEarned} now={now} />
    </>
  );
}
