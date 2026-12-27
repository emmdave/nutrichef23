import Link from "next/link";
import { CalendarDays, Stethoscope } from "lucide-react";
import { lagosDayKey } from "@/lib/consultations/core";
import {
  activePatientCount,
  clock,
  greeting,
  licenceState,
  longDay,
  nextSession,
  sessionLine,
  sessionPhase,
  summarisePatients,
  visitLabel,
  type Session,
} from "@/lib/dietitian/core";
import type { Practice } from "@/lib/dietitian/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard, StatRow } from "@/components/ui/stat";

export type DietitianTodayData = { practice: Practice; sessions: Session[]; weekEarned: number; now: Date };

/** "₦48.5k" once the week's total no longer fits the small tile. */
function compactNaira(n: number): string {
  if (n < 10000) return formatNaira(n);
  return `₦${(Math.floor(n / 100) / 10).toLocaleString("en-NG", { maximumFractionDigits: 1 })}k`;
}

/** Dietitian · Today: licence pill, stats, the next session and today's schedule. */
export function DietitianTodayView({ practice, sessions, weekEarned, now }: DietitianTodayData) {
  const todayKey = lagosDayKey(now);
  const today = sessions.filter((s) => lagosDayKey(new Date(s.scheduledAt)) === todayKey);
  const next = nextSession(sessions, now);
  const patients = summarisePatients(sessions, now);
  const licence = licenceState(practice.licenceExpiry, now);
  const firstName = practice.name.trim().split(/\s+/)[0] ?? practice.name;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">{longDay(now)}</p>
          <h1 className="truncate text-[22px] font-extrabold tracking-[-0.01em] text-ink">
            {greeting(now)}, {firstName}
          </h1>
        </div>
        <LicencePill state={licence.state} />
      </header>

      <PracticeNotice practice={practice} licence={licence} />

      <StatRow>
        <StatCard value={today.filter((s) => sessionPhase(s, now) !== "cancelled").length} label="Sessions today" />
        <StatCard value={activePatientCount(patients, now)} label="Active patients" />
        <StatCard value={<span title={formatNaira(weekEarned)}>{compactNaira(weekEarned)}</span>} label="This week" />
      </StatRow>

      {next ? <NextSessionCard session={next} now={now} /> : null}

      <section aria-labelledby="schedule" className="flex flex-col gap-2.5">
        <SectionHeader title={<span id="schedule">Today&apos;s schedule</span>} action={{ label: "Calendar", href: "/dietitian/calendar" }} />
        {today.length ? (
          <ul className="flex flex-col gap-2.5">
            {today.map((s) => {
              const phase = sessionPhase(s, now);
              const closed = phase === "done" || phase === "missed";
              return (
                <li key={s.id}>
                  <Link
                    href={`/dietitian/patients/${s.patientId}`}
                    className={cn(
                      "flex min-h-[60px] items-center gap-4 rounded-card-lg border border-border bg-card px-4 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary",
                      closed && "bg-[#fbfaf7]",
                    )}
                  >
                    <span className={cn("w-12 shrink-0 text-[15px] font-extrabold tabular-nums", closed ? "text-muted" : "text-ink")}>{clock(new Date(s.scheduledAt))}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[15px] font-bold", closed ? "text-muted" : "text-ink")}>{s.patientName}</span>
                      <span className="block truncate text-xs text-muted">
                        {phase === "done" ? "Done" : phase === "missed" ? "Missed" : phase === "live" ? "Live now" : visitLabel(s.visitNumber)}
                        {s.isTest ? " · Test booking" : ""}
                      </span>
                    </span>
                    {s.id === next?.id ? <span className="size-2 shrink-0 rounded-full bg-orange" aria-label="Next" /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState Icon={CalendarDays} title="No sessions today">
            {practice.acceptingBookings ? "New bookings show up here and in your calendar." : "You've paused bookings. Turn them back on in Account."}
          </EmptyState>
        )}
      </section>
    </main>
  );
}

function NextSessionCard({ session: s, now }: { session: Session; now: Date }) {
  const phase = sessionPhase(s, now);
  const minsTo = Math.ceil((Date.parse(s.scheduledAt) - now.getTime()) / 60_000);
  const eyebrow =
    phase === "live" ? "Session live" : phase === "overrun" ? "Session to close" : minsTo <= 90 ? `Next session · in ${minsTo} min` : `Next session · ${sessionLine(s, now)}`;
  const base = `/dietitian/patients/${s.patientId}`;
  return (
    <section aria-label="Next session" className="flex flex-col gap-4 rounded-hero bg-primary p-5 text-white">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-hero-muted uppercase">{eyebrow}</p>
        <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold">Chat · {s.durationMins} min</span>
      </div>
      <div className="flex items-center gap-3">
        <Avatar name={s.patientName} size="lg" tone="mint" />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-extrabold">{s.patientName}</p>
          <p className="text-[13px] text-[#dcefe4]">
            {visitLabel(s.visitNumber)}
            {s.isTest ? " · Test booking" : ""}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          href={`${base}?tab=notes`}
          className="flex min-h-12 items-center justify-center rounded-button border border-white/25 text-sm font-bold outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
        >
          View notes
        </Link>
        <Link
          href={`${base}?tab=chat`}
          className="flex min-h-12 items-center justify-center rounded-button bg-white text-sm font-bold text-primary outline-none hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
        >
          Open chat
        </Link>
      </div>
    </section>
  );
}

function LicencePill({ state }: { state: ReturnType<typeof licenceState>["state"] }) {
  if (state === "valid") return <Badge tone="success">Licence valid</Badge>;
  if (state === "expiring") return <Badge tone="attention">Licence expiring</Badge>;
  if (state === "expired") return <Badge tone="danger">Licence expired</Badge>;
  return <Badge tone="neutral">Licence not on file</Badge>;
}

/** Why patients may not be able to book right now. */
export function PracticeNotice({ practice, licence }: { practice: Practice; licence: ReturnType<typeof licenceState> }) {
  if (practice.verification !== "verified") {
    const text = {
      pending: "Patients can't book you yet. You can set your hours and fee meanwhile.",
      expired: "Patients can't book you. Upload your renewed licence.",
      suspended: "Patients can't book you right now. Contact NutriChef support.",
      rejected: "Patients can't book you. Check your documents.",
    }[practice.verification];
    return (
      <Banner tone={practice.verification === "pending" ? "info" : "danger"} title={practice.verification === "pending" ? "Verification in progress." : "Not verified."} href={practice.verification === "suspended" ? undefined : "/dietitian/account/documents"}>
        {text}
      </Banner>
    );
  }
  if (licence.state === "expired") {
    return (
      <Banner tone="danger" title="Your licence has expired." href="/dietitian/account/documents">
        Patients can&apos;t book you until a current licence is approved.
      </Banner>
    );
  }
  if (licence.state === "expiring") {
    return (
      <Banner tone="attention" title={`Licence expires in ${licence.daysLeft} ${licence.daysLeft === 1 ? "day" : "days"}.`} href="/dietitian/account/documents">
        Upload your renewed licence to keep taking bookings.
      </Banner>
    );
  }
  if (!practice.hoursStart || !practice.availableDays.length || practice.fee === null) {
    return (
      <Banner tone="attention" title="Set your hours and fee." href="/dietitian/account/availability">
        Patients can only book times inside your weekly availability.
      </Banner>
    );
  }
  return null;
}

/** For a dietitian whose practice listing hasn't been created yet (approval sets it up). */
export function NoPractice() {
  return (
    <main className="px-5 pt-10">
      <EmptyState Icon={Stethoscope} title="Your practice is being set up">
        We create your profile when your application is approved. If it was approved and you still see this, contact NutriChef support.
      </EmptyState>
      <div className="mt-4">
        <ButtonLink href="/dietitian/account" variant="secondary" block>
          Account
        </ButtonLink>
      </div>
    </main>
  );
}

