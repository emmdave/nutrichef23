import { CalendarDays, MessageSquare } from "lucide-react";
import { formatWhen, isUpcoming, statusBadge } from "@/lib/consultations/core";
import type { AppointmentSummary } from "@/lib/consultations/server";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile, ListGroup, ListRow } from "@/components/ui/list";
import { TopBar } from "@/components/ui/top-bar";

/** Profile > Appointments: upcoming consultations (soonest first), then past ones. */
export function AppointmentsView({ appointments, now = new Date() }: { appointments: AppointmentSummary[]; now?: Date }) {
  const upcoming = appointments
    .filter((a) => isUpcoming(a.status, new Date(a.scheduledAt), a.durationMins, now))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const past = appointments.filter((a) => !upcoming.includes(a));

  return (
    <main className="flex flex-1 flex-col pb-10">
      <TopBar title="Appointments" backHref="/profile" />
      <div className="flex flex-col gap-5 px-5">
        {!appointments.length ? (
          <EmptyState
            Icon={CalendarDays}
            title="No consultations yet"
            actions={
              <ButtonLink href="/dietitians" block>
                Book a dietitian
              </ButtonLink>
            }
          >
            Book a chat with a licensed dietitian and it will show up here.
          </EmptyState>
        ) : null}
        {upcoming.length ? <Group title="Upcoming" items={upcoming} now={now} /> : null}
        {past.length ? <Group title="Past" items={past} now={now} /> : null}
        {appointments.length ? (
          <ButtonLink href="/dietitians" variant="secondary" block>
            Book another consultation
          </ButtonLink>
        ) : null}
      </div>
    </main>
  );
}

function Group({ title, items, now }: { title: string; items: AppointmentSummary[]; now: Date }) {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      <ListGroup>
        {items.map((a) => {
          const when = new Date(a.scheduledAt);
          const badge = statusBadge(a.status, when, now);
          return (
            <ListRow
              key={a.id}
              href={`/appointments/${a.id}`}
              leading={
                <IconTile>
                  <MessageSquare />
                </IconTile>
              }
              title={a.dietitianName}
              subtitle={`${formatWhen(when, now)} · Chat${a.isTest ? " · Test" : ""}`}
              trailing={<Badge tone={badge.tone}>{badge.label}</Badge>}
            />
          );
        })}
      </ListGroup>
    </section>
  );
}
