import { RoleScreen } from "@/components/auth/role-screen";
import { CalendarView, type CalendarMode } from "@/components/dietitian/calendar-view";
import { NoPractice } from "@/components/dietitian/today-view";
import { checkAccess } from "@/lib/auth/session";
import { lagosDayKey } from "@/lib/consultations/core";
import { isDayKey } from "@/lib/dietitian/core";
import { getPractice, listSessions } from "@/lib/dietitian/server";

// Dietitian · Calendar: ?view=day|week|month&date=YYYY-MM-DD (Lagos dates). Week is the default.
export default function DietitianCalendarPage({ searchParams }: PageProps<"/dietitian/calendar">) {
  return (
    <RoleScreen role="dietitian">
      <Calendar searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Calendar({ searchParams }: { searchParams: PageProps<"/dietitian/calendar">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("dietitian")]);
  if (!access.ok) return null;
  const userId = access.session.userId;
  const practice = await getPractice(userId);
  if (!practice) return <NoPractice />;
  const now = new Date();
  const mode: CalendarMode = params.view === "day" || params.view === "month" ? params.view : "week";
  const dateKey = isDayKey(params.date) ? params.date : lagosDayKey(now);
  const sessions = await listSessions(userId);
  return <CalendarView practice={practice} sessions={sessions} mode={mode} dateKey={dateKey} now={now} />;
}
