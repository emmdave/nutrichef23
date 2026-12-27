import Link from "next/link";
import { Check, CircleAlert, Clock, X } from "lucide-react";
import { ROLE_FORMS } from "@/lib/applications/core";
import { DOCUMENT_STATE_LABEL, documentState, maskedAccount, type DocumentRecord } from "@/lib/chef/core";
import { daysLabel, hoursLabel } from "@/lib/dietitian/core";
import type { Practice } from "@/lib/dietitian/server";
import type { Session } from "@/lib/auth/session";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Card, SectionLabel } from "@/components/ui/card";
import { IconTile, ListGroup, ListRow } from "@/components/ui/list";
import { RoleSwitcher } from "@/components/auth/role-switcher";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AcceptingSwitch } from "./accepting-switch";

const BADGE: Record<Practice["verification"], { label: string; tone: "success" | "warning" | "danger" }> = {
  verified: { label: "Verified dietitian", tone: "success" },
  pending: { label: "Verification pending", tone: "warning" },
  expired: { label: "Verification expired", tone: "danger" },
  suspended: { label: "Paused", tone: "danger" },
  rejected: { label: "Not verified", tone: "danger" },
};

/** Dietitian · Account: bookings switch, availability, licence and documents, switch apps, sign out. */
export function DietitianAccountView({
  practice,
  documents,
  payoutAccount,
  session,
  today,
}: {
  practice: Practice;
  documents: DocumentRecord[];
  payoutAccount: { bankName: string | null; accountNumber: string } | null;
  session: Session | null;
  today: Date;
}) {
  const badge = BADGE[practice.verification];
  const states = ROLE_FORMS.dietitian.documents.map((def) => ({ def, ...documentState(documents.filter((d) => d.kind === def.kind), today) }));
  const urgent = states.find((s) => s.def.expires && (s.state === "expiring" || s.state === "expired"));
  const days = daysLabel(practice.availableDays);
  const hours = hoursLabel(practice.hoursStart, practice.hoursEnd);
  const account = payoutAccount ? maskedAccount(payoutAccount.accountNumber, null) : null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Account</h1>

      <Card padding="lg" className="flex items-center gap-3.5">
        <Avatar name={practice.name} size="lg" tone="mint" shape="rounded" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-extrabold text-ink">{practice.name}</p>
          <Badge tone={badge.tone} className="mt-1">
            {badge.label}
          </Badge>
        </div>
        {practice.verification === "verified" ? (
          <Link href={`/dietitians/${practice.id}`} className="shrink-0 rounded-sm text-sm font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
            View profile
          </Link>
        ) : null}
      </Card>

      {urgent ? (
        <Banner
          tone={urgent.state === "expired" ? "danger" : "attention"}
          href={`/dietitian/account/documents#${urgent.def.kind}`}
          title={urgent.state === "expired" ? `${urgent.def.label} has expired.` : `Licence expires ${urgent.daysLeft === 0 ? "today" : `in ${urgent.daysLeft} ${urgent.daysLeft === 1 ? "day" : "days"}`}.`}
        >
          Upload the renewed one to keep taking bookings.
        </Banner>
      ) : null}

      <Card padding="lg">
        <AcceptingSwitch on={practice.acceptingBookings} />
      </Card>

      <section className="flex flex-col gap-2">
        <SectionLabel>Practice</SectionLabel>
        <ListGroup label="Practice settings">
          <ListRow href="/dietitian/account/availability" title="Weekly availability" subtitle={days && hours ? `${days} · ${hours}` : undefined} trailing={days && hours ? undefined : "Not set"} />
          <ListRow href="/dietitian/account/availability" title="Session fee" trailing={practice.fee === null ? "Not set" : `${formatNaira(practice.fee)} · ${practice.durationMins} min`} />
          <ListRow title="Payout account" subtitle={account ? undefined : "Added when your application is approved"} trailing={account ?? "Not set"} />
        </ListGroup>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Verification</SectionLabel>
        <ListGroup label="Verification documents">
          {states.map(({ def, state, note }) => {
            const l = DOCUMENT_STATE_LABEL[state];
            return (
              <ListRow
                key={def.kind}
                href={`/dietitian/account/documents#${def.kind}`}
                chevron={false}
                leading={
                  <IconTile size="sm" tone={state === "approved" ? "success" : state === "pending" ? "neutral" : state === "expiring" ? "attention" : "danger"}>
                    {state === "approved" ? <Check strokeWidth={3} /> : state === "pending" ? <Clock /> : state === "rejected" || state === "missing" ? <X /> : <CircleAlert />}
                  </IconTile>
                }
                title={def.kind === "id_card" ? "Identity (NIN)" : def.label}
                subtitle={note ?? undefined}
                trailing={<span className={cn("font-semibold", l.tone === "danger" ? "text-danger" : l.tone === "attention" ? "font-bold text-attention-ink" : "text-muted")}>{l.label}</span>}
              />
            );
          })}
        </ListGroup>
      </section>

      {session ? <RoleSwitcher session={session} current="dietitian" /> : null}
      <SignOutButton />
    </main>
  );
}
