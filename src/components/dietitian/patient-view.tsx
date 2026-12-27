import { Lock, Plus, Salad } from "lucide-react";
import { goalLabel, ACTIVITY_LEVELS, SEX_OPTIONS } from "@/lib/onboarding/core";
import { nextSession, planHeadline, sessionLine, whenLabel } from "@/lib/dietitian/core";
import type { PatientData } from "@/lib/dietitian/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { UnderlineTabs } from "@/components/ui/tabs";
import { TopBar } from "@/components/ui/top-bar";
import { ChatPanel } from "@/components/messages/chat-panel";
import { NotesPanel, SendPlanButton, SessionActions } from "./patient-panels";

export const PATIENT_TABS = ["chat", "notes", "plan", "health"] as const;
export type PatientTab = (typeof PATIENT_TABS)[number];

/** Dietitian · Patient chat & plan: one patient's chat, private notes, meal plans and shared health info. */
export function PatientView({ patient, tab, now }: { patient: PatientData; tab: PatientTab; now: Date }) {
  const base = `/dietitian/patients/${patient.id}`;
  const focus = nextSession(patient.sessions, now) ?? patient.sessions[patient.sessions.length - 1];
  const live = focus ? sessionLine(focus, now) : null;

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <div className="sticky top-0 z-10 bg-background">
        <TopBar
          backHref="/dietitian/patients"
          leading={<Avatar name={patient.name} tone="mint" size="lg" />}
          title={patient.name}
          subtitle={<span className={live?.startsWith("Session live") ? "font-semibold text-primary" : undefined}>{live}</span>}
          className="pb-2"
        />
        <UnderlineTabs
          label="Patient"
          value={tab}
          className="px-5"
          items={[
            { value: "chat", label: "Chat", href: `${base}?tab=chat` },
            { value: "notes", label: "Private notes", href: `${base}?tab=notes` },
            { value: "plan", label: "Meal plan", href: `${base}?tab=plan` },
            { value: "health", label: "Health info", href: `${base}?tab=health` },
          ]}
        />
      </div>

      {tab === "chat" ? (
        <>
          {focus ? <SessionActions appointmentId={focus.id} status={focus.status} scheduledAt={focus.scheduledAt} nowIso={now.toISOString()} /> : null}
          {patient.thread ? (
            <ChatPanel
              threadId={patient.thread.id}
              messages={patient.thread.messages}
              active={patient.thread.active}
              planHrefPrefix={`${base}/plans/`}
              emptyText={`Say hello to ${patient.name.split(" ")[0]}. Your chat is private to the two of you.`}
              now={now}
              suggestions={[
                { label: "Send meal plan", href: `${base}?tab=plan` },
                { label: "Add private note", href: `${base}?tab=notes` },
                {
                  label: "Book follow-up",
                  text: "Let's have a follow-up in two weeks. You can pick a time on my profile under Book a dietitian.",
                },
              ]}
            />
          ) : (
            <p className="px-5 pt-8 text-center text-sm text-muted">The chat opens once the booking is confirmed.</p>
          )}
        </>
      ) : null}

      {tab === "notes" ? <NotesPanel patientId={patient.id} appointmentId={focus?.id ?? null} notes={patient.notes} nowIso={now.toISOString()} /> : null}

      {tab === "plan" ? <PlansTab patient={patient} now={now} /> : null}

      {tab === "health" ? <HealthTab patient={patient} now={now} /> : null}
    </main>
  );
}

function PlansTab({ patient, now }: { patient: PatientData; now: Date }) {
  const base = `/dietitian/patients/${patient.id}`;
  return (
    <div className="flex flex-col gap-3 px-5 pt-4 pb-10">
      <ButtonLink href={`${base}/plans/new`} block icon={<Plus className="size-4" aria-hidden />}>
        New meal plan
      </ButtonLink>
      {patient.plans.length ? (
        <ul className="flex flex-col gap-2.5" aria-label="Meal plans">
          {patient.plans.map((p) => (
            <li key={p.id}>
              <Card padding="lg" className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px] font-extrabold text-ink">{planHeadline(p.title, p.calories)}</h3>
                  <Badge tone={p.status === "draft" ? "neutral" : p.active ? "success" : "neutral"}>{p.status === "draft" ? "Draft" : p.active ? "Current" : "Earlier"}</Badge>
                </div>
                <ul className="flex flex-col gap-1 text-[13px] text-muted">
                  {p.meals.slice(0, 3).map((m) => (
                    <li key={m.slot} className="truncate">
                      <span className="font-semibold text-ink">{m.slot}:</span> {m.text}
                    </li>
                  ))}
                  {p.meals.length > 3 ? <li>+{p.meals.length - 3} more</li> : null}
                </ul>
                <p className="text-xs text-muted">Updated {whenLabel(new Date(p.updatedAt), now)}</p>
                <div className="flex gap-2">
                  <ButtonLink href={`${base}/plans/${p.id}`} variant="secondary" size="md" className="flex-1">
                    Edit
                  </ButtonLink>
                  {patient.thread?.active ? <SendPlanButton threadId={patient.thread.id} planId={p.id} sent={p.status === "shared"} /> : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState Icon={Salad} title="No meal plans yet">
          Write a plan here, then send it in the chat. Patients only see it once you send it.
        </EmptyState>
      )}
    </div>
  );
}

function HealthTab({ patient, now }: { patient: PatientData; now: Date }) {
  const h = patient.health;
  const first = patient.name.split(" ")[0];
  if (!h.shared) {
    return (
      <div className="px-5 pt-4 pb-10">
        <EmptyState Icon={Lock} title="Not shared with you">
          {first} hasn&apos;t shared their health goals with you. Patients choose this on their consultation page. You can ask in the chat.
        </EmptyState>
      </div>
    );
  }
  const rows: [string, string | null][] = [
    ["Goals", h.goals.length ? h.goals.map(goalLabel).join(", ") : null],
    ["Doesn't eat", h.avoidedFoods.length ? h.avoidedFoods.join(", ") : null],
    ["Age", h.age ? String(h.age) : null],
    ["Sex", h.sex ? (SEX_OPTIONS.find((s) => s.id === h.sex)?.label ?? h.sex) : null],
    ["Height", h.heightCm ? `${h.heightCm} cm` : null],
    ["Weight", h.weightKg ? `${h.weightKg} kg` : null],
    ["Activity", h.activity ? (ACTIVITY_LEVELS.find((a) => a.id === h.activity)?.label ?? h.activity) : null],
  ];
  return (
    <div className="flex flex-col gap-3 px-5 pt-4 pb-10">
      <p className="text-[13px] text-muted">
        Shared by {first} with you only{h.updatedAt ? `. Updated ${whenLabel(new Date(h.updatedAt), now)}` : ""}. They can stop sharing at any time.
      </p>
      <Card padding="lg">
        <dl className="flex flex-col divide-y divide-divider">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-semibold text-ink">{value ?? "Not given"}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
