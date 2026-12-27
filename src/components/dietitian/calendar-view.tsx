import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { lagosDayKey } from "@/lib/consultations/core";
import {
  DAY_CODES,
  HELD,
  addDays,
  buildWeek,
  clock,
  daysLabel,
  hourLabel,
  hoursLabel,
  longDay,
  mondayOf,
  monthGrid,
  monthLabel,
  rangeLabel,
  sessionPhase,
  visitLabel,
  worksOn,
  type Session,
} from "@/lib/dietitian/core";
import type { Practice } from "@/lib/dietitian/server";
import { cn } from "@/lib/cn";
import { ButtonLink, IconLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/tabs";

export type CalendarMode = "day" | "week" | "month";

const HOUR_PX = 48;

/** Dietitian · Calendar: day, week (canvas) or month, with "Set weekly availability". */
export function CalendarView({ practice, sessions, mode, dateKey, now }: { practice: Practice; sessions: Session[]; mode: CalendarMode; dateKey: string; now: Date }) {
  const href = (m: CalendarMode, d: string) => `/dietitian/calendar?view=${m}&date=${d}`;
  const step = mode === "day" ? 1 : mode === "week" ? 7 : 0;
  const prev = mode === "month" ? shiftMonth(dateKey, -1) : addDays(dateKey, -step);
  const next = mode === "month" ? shiftMonth(dateKey, 1) : addDays(dateKey, step);
  const monday = mondayOf(dateKey);
  const subtitle =
    mode === "day" ? longDay(new Date(`${dateKey}T12:00:00+01:00`)) : mode === "week" ? rangeLabel(monday, addDays(monday, 6)) : monthLabel(dateKey);
  const availability = { days: practice.availableDays, start: practice.hoursStart, end: practice.hoursEnd };
  const week = mode === "week" ? buildWeek(monday, sessions, availability, now) : null;
  if (week) {
    // The subtitle covers the columns actually shown (Mon–Sat unless Sunday is worked).
    const last = week.days[week.days.length - 1].key;
    return (
      <Frame title={rangeLabel(monday, last)} prev={href(mode, prev)} next={href(mode, next)} mode={mode} href={href} dateKey={dateKey}>
        <WeekGrid week={week} />
      </Frame>
    );
  }
  return (
    <Frame title={subtitle} prev={href(mode, prev)} next={href(mode, next)} mode={mode} href={href} dateKey={dateKey}>
      {mode === "day" ? <DayList dateKey={dateKey} sessions={sessions} practice={practice} now={now} /> : <MonthGrid dateKey={dateKey} sessions={sessions} practice={practice} now={now} />}
    </Frame>
  );
}

function Frame({
  title,
  prev,
  next,
  mode,
  href,
  dateKey,
  children,
}: {
  title: string;
  prev: string;
  next: string;
  mode: CalendarMode;
  href: (m: CalendarMode, d: string) => string;
  dateKey: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-ink">Calendar</h1>
          <p className="text-[13px] text-muted">{title}</p>
        </div>
        <IconLink href={prev} label="Previous">
          <ChevronLeft className="size-5" aria-hidden />
        </IconLink>
        <IconLink href={next} label="Next">
          <ChevronRight className="size-5" aria-hidden />
        </IconLink>
      </header>
      <SegmentedControl
        label="Calendar view"
        value={mode}
        items={[
          { value: "day", label: "Day", href: href("day", dateKey) },
          { value: "week", label: "Week", href: href("week", dateKey) },
          { value: "month", label: "Month", href: href("month", dateKey) },
        ]}
      />
      {children}
      <ButtonLink href="/dietitian/account/availability" variant="secondary" block icon={<Clock className="size-4" aria-hidden />}>
        Set weekly availability
      </ButtonLink>
    </main>
  );
}

function WeekGrid({ week }: { week: ReturnType<typeof buildWeek> }) {
  const hours = Array.from({ length: week.lastHour - week.firstHour + 1 }, (_, i) => week.firstHour + i);
  const height = (week.lastHour - week.firstHour) * HOUR_PX;
  return (
    <Card padding="none" className="overflow-hidden p-3 pr-2">
      <div className="grid gap-x-1" style={{ gridTemplateColumns: `24px repeat(${week.days.length}, minmax(0, 1fr))` }}>
        <span aria-hidden />
        {week.days.map((d) => (
          <div key={d.key} className="flex flex-col items-center gap-0.5 pb-2 text-center">
            <span className="text-[11px] text-muted">{d.weekday}</span>
            <span className={cn("flex size-7 items-center justify-center rounded-full text-[15px] font-extrabold", d.isToday ? "bg-primary text-white" : "text-ink")}>{d.dayNum}</span>
          </div>
        ))}

        <div className="relative" style={{ height }} aria-hidden>
          {hours.map((h, i) => (
            <span key={h} className="absolute -translate-y-1/2 text-[11px] text-muted" style={{ top: i * HOUR_PX }}>
              {hourLabel(h)}
            </span>
          ))}
        </div>
        {week.days.map((d) => (
          <div key={d.key} className="relative" style={{ height }}>
            {hours.slice(0, -1).map((h, i) => (
              <span key={h} aria-hidden className="absolute inset-x-0 border-t border-divider" style={{ top: i * HOUR_PX }} />
            ))}
            {!d.working && !d.blocks.length ? (
              <div className="absolute inset-x-0 inset-y-0 flex items-center justify-center rounded-[10px] bg-sunken">
                <span className="text-[11px] font-semibold text-muted [writing-mode:vertical-rl] rotate-180">Day off</span>
              </div>
            ) : null}
            <ul aria-label={`${d.weekday} ${d.dayNum}`}>
              {d.blocks.map((b) => (
                <li key={b.id} className="absolute inset-x-0" style={{ top: ((b.startMin - week.firstHour * 60) / 60) * HOUR_PX, height: Math.max(28, (b.lengthMin / 60) * HOUR_PX - 2) }}>
                  <Link
                    href={b.href}
                    className={cn(
                      "block h-full overflow-hidden rounded-[10px] px-1.5 py-1 text-[11px] leading-tight font-bold outline-none focus-visible:ring-2 focus-visible:ring-ink",
                      b.tone === "session" ? "bg-primary text-white" : b.tone === "done" ? "bg-mint text-primary" : "bg-danger-soft text-danger-ink",
                    )}
                  >
                    {b.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

function DayList({ dateKey, sessions, practice, now }: { dateKey: string; sessions: Session[]; practice: Practice; now: Date }) {
  const day = sessions.filter((s) => HELD.includes(s.status) && lagosDayKey(new Date(s.scheduledAt)) === dateKey);
  const working = worksOn(practice.availableDays, dateKey);
  const hours = hoursLabel(practice.hoursStart, practice.hoursEnd);
  return (
    <section className="flex flex-col gap-2.5" aria-label="Sessions">
      <p className="px-1 text-[13px] text-muted">{working ? (hours ? `Open ${hours}` : "Working day, hours not set") : "Day off: patients can't book this day."}</p>
      {day.length ? (
        <ul className="flex flex-col gap-2.5">
          {day.map((s) => {
            const phase = sessionPhase(s, now);
            return (
              <li key={s.id}>
                <Link
                  href={`/dietitian/patients/${s.patientId}`}
                  className="flex min-h-[60px] items-center gap-4 rounded-card-lg border border-border bg-card px-4 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="w-12 shrink-0 text-[15px] font-extrabold tabular-nums text-ink">{clock(new Date(s.scheduledAt))}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-ink">{s.patientName}</span>
                    <span className="block truncate text-xs text-muted">
                      {phase === "done" ? "Done" : phase === "missed" ? "Missed" : visitLabel(s.visitNumber)} · {s.durationMins} min
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState Icon={CalendarDays} title="No sessions this day" />
      )}
    </section>
  );
}

function MonthGrid({ dateKey, sessions, practice, now }: { dateKey: string; sessions: Session[]; practice: Practice; now: Date }) {
  const month = dateKey.slice(0, 7);
  const todayKey = lagosDayKey(now);
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (!HELD.includes(s.status)) continue;
    const k = lagosDayKey(new Date(s.scheduledAt));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const days = daysLabel(practice.availableDays);
  return (
    <Card padding="md">
      <div className="grid grid-cols-7 gap-1 text-center">
        {DAY_CODES.map((d) => (
          <span key={d} className="pb-1 text-[11px] text-muted">
            {d.slice(0, 2)}
          </span>
        ))}
        {monthGrid(dateKey).map((k) => {
          const n = counts.get(k) ?? 0;
          const inMonth = k.startsWith(month);
          return (
            <Link
              key={k}
              href={`/dietitian/calendar?view=day&date=${k}`}
              aria-label={`${k}: ${n} ${n === 1 ? "session" : "sessions"}`}
              className={cn(
                "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-[10px] text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary",
                !inMonth && "opacity-40",
                worksOn(practice.availableDays, k) ? "hover:bg-background" : "bg-sunken/60",
              )}
            >
              <span className={cn("flex size-7 items-center justify-center rounded-full font-bold", k === todayKey ? "bg-primary text-white" : "text-ink")}>{Number(k.slice(8))}</span>
              <span className={cn("h-1.5 text-[10px] leading-none font-bold text-primary", !n && "invisible")}>{n > 3 ? `${n}` : "•".repeat(n || 1)}</span>
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">{days ? `You work ${days}. Grey days are days off.` : "Set your working days so patients can book."}</p>
    </Card>
  );
}

function shiftMonth(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}
