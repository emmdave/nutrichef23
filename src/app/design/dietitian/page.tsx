import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLE_FORMS } from "@/lib/applications/core";
import { documentState, type DocumentRecord } from "@/lib/chef/core";
import type { Earnings } from "@/lib/chef/server";
import { numberVisits, summarisePatients, type Session } from "@/lib/dietitian/core";
import type { ChatMessage, MealPlan, PatientData, Practice } from "@/lib/dietitian/server";
import type { ChatSummary, MyMealPlan } from "@/lib/messages/server";
import { DocumentsView } from "@/components/chef/documents-view";
import { EarningsView } from "@/components/chef/earnings-view";
import { DietitianAccountView } from "@/components/dietitian/account-view";
import { AvailabilityForm } from "@/components/dietitian/availability-form";
import { CalendarView } from "@/components/dietitian/calendar-view";
import { PatientView, type PatientTab } from "@/components/dietitian/patient-view";
import { PatientsView } from "@/components/dietitian/patients-view";
import { PlanForm } from "@/components/dietitian/plan-form";
import { DietitianTodayView } from "@/components/dietitian/today-view";
import { ChatPanel } from "@/components/messages/chat-panel";
import { ChatsView } from "@/components/messages/chats-view";
import { MealPlanView } from "@/components/messages/meal-plan-view";
import { HealthShareCard } from "@/components/customer/health-share-card";
import { BottomNav } from "@/components/nav/bottom-nav";
import { Avatar } from "@/components/ui/avatar";
import { TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = { title: "Dietitian screens preview" };

// Development-only preview of the dietitian dashboard and the patient's chat, with canvas sample
// data (Mon 7 Dec 2026, 11:05 in Lagos). 404 in production.

const NOW = new Date("2026-12-07T10:05:00Z");
const USER = "8b9cadbe-cf01-4a2b-9c3d-4e5f60718293";
const at = (lagos: string) => new Date(`${lagos}+01:00`).toISOString();
const P = { tobi: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", ngozi: "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", aisha: "3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f", femi: "4d5e6f7a-8b9c-4dae-9f1a-3b4c5d6e7f80" };

const practice: Practice = {
  id: "9c0d1e2f-3a4b-4c5d-8e6f-708192a3b4c5",
  name: "Amara Obi",
  specialty: "Weight management",
  verification: "verified",
  licenceExpiry: "2027-09-30",
  acceptingBookings: true,
  availableDays: ["Mon", "Tue", "Thu", "Fri"],
  hoursStart: "09:00:00",
  hoursEnd: "17:00:00",
  durationMins: 30,
  noticeHours: 2,
  fee: 7500,
};

let n = 0;
const row = (patientId: string, patientName: string, lagos: string, status: Session["status"] = "booked"): Omit<Session, "visitNumber"> => ({
  id: `5e6f7a8b-9cad-4bef-8a01-${String(++n).padStart(12, "0")}`,
  reference: `DC-4829${String(n).padStart(2, "0")}`,
  patientId,
  patientName,
  scheduledAt: at(lagos),
  durationMins: 30,
  status,
  fee: 7500,
  isTest: false,
});

const sessions: Session[] = numberVisits([
  row(P.tobi, "Tobi Ade", "2026-11-16T11:30:00", "completed"),
  row(P.tobi, "Tobi Ade", "2026-11-30T11:30:00", "completed"),
  row(P.femi, "Femi Bello", "2026-12-07T09:00:00", "completed"),
  row(P.tobi, "Tobi Ade", "2026-12-07T11:30:00"),
  row(P.ngozi, "Ngozi Eze", "2026-12-07T13:00:00"),
  row(P.aisha, "Aisha Musa", "2026-11-23T15:30:00", "completed"),
  row(P.aisha, "Aisha Musa", "2026-12-07T15:30:00"),
  row(P.femi, "Femi Bello", "2026-12-08T10:00:00"),
  row(P.ngozi, "Ngozi Eze", "2026-12-08T14:00:00"),
  row(P.aisha, "Aisha Musa", "2026-12-10T11:00:00"),
  row(P.femi, "Femi Bello", "2026-12-11T12:00:00"),
]).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

const plan: MealPlan = {
  id: "6f7a8b9c-adbe-4cf0-9a12-3b4c5d6e7f80",
  title: "Week 3",
  calories: 1600,
  instructions: "Move dinner to 7:30 PM. A glass of water before each meal.",
  meals: [
    { slot: "Breakfast", text: "Oats with banana and a spoon of groundnuts" },
    { slot: "Morning snack", text: "1 orange or 2 slices of pawpaw" },
    { slot: "Lunch", text: "Brown rice, vegetable soup and grilled fish" },
    { slot: "Dinner", text: "Moi moi with garden egg sauce, 7:30 PM" },
    { slot: "Evening snack", text: "Greek yoghurt or a handful of groundnuts at 9 PM" },
  ],
  status: "shared",
  active: true,
  updatedAt: at("2026-12-07T11:36:00"),
};

const msg = (id: number, mine: boolean, body: string, lagos: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: `7a8b9cad-becf-4d01-8b23-${String(id).padStart(12, "0")}`,
  mine,
  body,
  status: "sent",
  createdAt: at(lagos),
  plan: null,
  ...extra,
});

// As the dietitian sees it ("mine" = the dietitian's).
const messages: ChatMessage[] = [
  msg(1, false, "Good morning! I followed the plan but I'm still snacking late at night.", "2026-12-07T11:31:00"),
  msg(2, true, "That's common in week 3. What time is your last meal, and what do you usually snack on?", "2026-12-07T11:32:00"),
  msg(3, false, "Dinner around 7. Then biscuits or chin chin around 10.", "2026-12-07T11:34:00"),
  msg(4, true, "Let's move dinner to 7:30 and add a protein snack at 9, like Greek yoghurt or groundnuts. I'll update your plan now.", "2026-12-07T11:36:00"),
  msg(5, true, "Meal plan: Week 3", "2026-12-07T11:36:30", { plan: { id: plan.id, title: plan.title, calories: plan.calories, meals: plan.meals.length } }),
];

const patient: PatientData = {
  id: P.tobi,
  name: "Tobi Ade",
  sessions: sessions.filter((s) => s.patientId === P.tobi),
  thread: { id: "8b9cadbe-cf01-4a12-9c34-5d6e7f8091a2", active: true, messages },
  notes: [
    { id: "9cadbecf-0112-4a23-8d45-6e7f8091a2b3", note: "Week 3. Late-night snacking (biscuits, chin chin ~10 PM). Moved dinner to 7:30, protein snack at 9. Check fasting sugar readings next session.", recommendations: null, createdAt: at("2026-12-07T11:40:00"), appointmentId: null },
    { id: "adbecf01-1223-4b34-9e56-7f8091a2b3c4", note: "Down 1.8 kg since first visit. Walking 20 min after lunch most days.", recommendations: null, createdAt: at("2026-11-30T12:05:00"), appointmentId: null },
  ],
  plans: [plan, { ...plan, id: "becf0112-2334-4c45-8f67-8091a2b3c4d5", title: "Week 4 (draft)", status: "draft", active: false, updatedAt: at("2026-12-07T11:50:00") }],
  health: { shared: true, goals: ["lose_weight", "manage_blood_sugar"], avoidedFoods: ["Pork"], age: 34, sex: "female", heightCm: 165, weightKg: 82.4, activity: "light", updatedAt: at("2026-11-14T09:00:00") },
};

const weekEarned = 20250;

const earnings: Earnings = {
  entries: sessions
    .filter((s) => s.status === "completed")
    .map((s) => ({ id: s.id, orderNumber: s.reference, net: 6750, paid: 0, feeRate: 10, status: "eligible" as const, isTest: false, createdAt: new Date(Date.parse(s.scheduledAt) + 30 * 60_000).toISOString() })),
  withdrawals: [],
  pendingSubtotals: sessions.filter((s) => s.status === "booked").map((s) => s.fee),
  rate: 10,
  payoutAccount: { bankName: "GTBank", accountNumber: "0123456789" },
};

const documents: DocumentRecord[] = [
  { kind: "id_card", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T09:00:00Z" },
  { kind: "practising_licence", status: "approved", expiresAt: "2026-12-28", reviewNote: null, createdAt: "2026-10-01T09:00:00Z" },
  { kind: "qualification", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T09:00:00Z" },
];

const chats: ChatSummary[] = [
  { id: patient.thread!.id, partnerName: "Amara Obi", partnerType: "dietitian", partnerUserId: USER, lastAt: at("2026-12-07T11:36:30"), preview: "Meal plan: Week 3", active: true },
];

const myPlan: MyMealPlan = { id: plan.id, title: plan.title, dietitianName: "Amara Obi", calories: plan.calories, instructions: plan.instructions, meals: plan.meals, active: true, updatedAt: plan.updatedAt };

const SCREENS = ["today", "today-empty", "calendar", "calendar-day", "calendar-month", "patients", "chat", "notes", "plan", "health", "health-private", "plan-edit", "availability", "earnings", "account", "documents", "customer-messages", "customer-chat", "customer-plan", "customer-share"] as const;

export default function DietitianPreview({ searchParams }: PageProps<"/design/dietitian">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/dietitian">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "today";
  const detail = ["chat", "notes", "plan", "health", "health-private", "plan-edit", "availability", "documents", "customer-chat", "customer-plan", "customer-share"].includes(which);
  const customer = which.startsWith("customer");

  return (
    <div className={detail ? "mx-auto flex w-full max-w-md flex-1 flex-col" : "mx-auto flex w-full max-w-md flex-1 flex-col pb-24"}>
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/dietitian?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which === "today" || which === "today-empty" ? (
        <DietitianTodayView
          practice={which === "today" ? practice : { ...practice, hoursStart: null, availableDays: [] }}
          sessions={which === "today" ? sessions : []}
          weekEarned={which === "today" ? weekEarned : 0}
          now={NOW}
        />
      ) : which.startsWith("calendar") ? (
        <CalendarView practice={practice} sessions={sessions} mode={which === "calendar-day" ? "day" : which === "calendar-month" ? "month" : "week"} dateKey="2026-12-07" now={NOW} />
      ) : which === "patients" ? (
        <PatientsView patients={summarisePatients(sessions, NOW)} query="" now={NOW} />
      ) : ["chat", "notes", "plan", "health", "health-private"].includes(which) ? (
        <PatientView
          patient={which === "health-private" ? { ...patient, health: { ...patient.health, shared: false } } : patient}
          tab={(which === "health-private" ? "health" : which) as PatientTab}
          now={new Date("2026-12-07T10:38:00Z")}
        />
      ) : which === "plan-edit" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/dietitian?screen=plan" title="Week 3" subtitle="Sent · Tobi Ade" />
          <PlanForm patientId={P.tobi} patientName="Tobi Ade" plan={plan} canSend />
        </main>
      ) : which === "availability" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/dietitian?screen=calendar" title="Weekly availability" />
          <AvailabilityForm practice={practice} />
        </main>
      ) : which === "earnings" ? (
        <EarningsView earnings={earnings} now={NOW} source="consultation" />
      ) : which === "account" ? (
        <DietitianAccountView practice={practice} documents={documents} payoutAccount={earnings.payoutAccount} session={null} today={NOW} />
      ) : which === "documents" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/dietitian?screen=account" title="Licence and documents" />
          <DocumentsView
            userId={USER}
            role="dietitian"
            documents={ROLE_FORMS.dietitian.documents.map((def) => {
              const mine = documents.filter((d) => d.kind === def.kind);
              const s = documentState(mine, NOW);
              return { def, state: s.state, daysLeft: s.daysLeft, note: s.note, expiresAt: mine[0]?.expiresAt ?? null };
            })}
          />
        </main>
      ) : which === "customer-messages" ? (
        <ChatsView chats={chats} now={NOW} />
      ) : which === "customer-chat" ? (
        <main className="flex min-h-dvh flex-1 flex-col">
          <TopBar backHref="/design/dietitian?screen=customer-messages" leading={<Avatar name="Amara Obi" tone="mint" size="lg" shape="rounded" />} title="Amara Obi" subtitle="Session live · 22 min left" />
          <ChatPanel
            threadId={patient.thread!.id}
            messages={messages.map((m) => ({ ...m, mine: !m.mine }))}
            active
            planHrefPrefix="/design/dietitian?screen=customer-plan&id="
            emptyText=""
            now={NOW}
          />
        </main>
      ) : which === "customer-plan" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/dietitian?screen=customer-chat" title="Meal plan" />
          <MealPlanView plan={myPlan} now={NOW} />
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-4 px-5 pt-4">
          <TopBar backHref="/design/dietitian?screen=customer-messages" title="Consultation" subtitle="DC-482904" className="px-0" />
          <HealthShareCard dietitianUserId={USER} dietitianName="Amara Obi" sharing={false} />
        </main>
      )}
      {detail ? null : <BottomNav app={customer ? "customer" : "dietitian"} />}
    </div>
  );
}
