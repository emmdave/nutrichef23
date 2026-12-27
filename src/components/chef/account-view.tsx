import Link from "next/link";
import { Check, CircleAlert, Clock, X } from "lucide-react";
import { ROLE_FORMS } from "@/lib/applications/core";
import { DOCUMENT_STATE_LABEL, documentState, formatOpeningHours, maskedAccount, type DocumentRecord } from "@/lib/chef/core";
import type { Kitchen } from "@/lib/chef/server";
import type { Session } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Card, SectionLabel } from "@/components/ui/card";
import { IconTile, ListGroup, ListRow } from "@/components/ui/list";
import { RoleSwitcher } from "@/components/auth/role-switcher";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type AccountData = {
  kitchen: Kitchen;
  documents: DocumentRecord[];
  payoutAccount: { bankName: string | null; accountNumber: string } | null;
  maxDeliveryKm: number | null;
  session: Session | null;
  today: Date;
};

const VERIFIED_BADGE: Record<Kitchen["verification"], { label: string; tone: "success" | "warning" | "danger" }> = {
  verified: { label: "Verified chef", tone: "success" },
  pending: { label: "Verification pending", tone: "warning" },
  expired: { label: "Verification expired", tone: "danger" },
  suspended: { label: "Paused", tone: "danger" },
  rejected: { label: "Not verified", tone: "danger" },
};

/** Chef · Account (canvas "Chef · Verification"): verification, kitchen settings, switch apps. */
export function ChefAccountView({ kitchen, documents, payoutAccount, maxDeliveryKm, session, today }: AccountData) {
  const badge = VERIFIED_BADGE[kitchen.verification];
  const defs = ROLE_FORMS.chef.documents;
  const states = defs.map((def) => ({ def, ...documentState(documents.filter((d) => d.kind === def.kind), today) }));
  const urgent = states.find((s) => s.def.expires && (s.state === "expiring" || s.state === "expired"));
  const hours = formatOpeningHours(kitchen.openingDays, kitchen.opensAt, kitchen.closesAt);
  const account = payoutAccount ? maskedAccount(payoutAccount.accountNumber, null) : null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Account</h1>

      <Card padding="lg" className="flex items-center gap-3.5">
        <Avatar name={kitchen.ownerName} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-extrabold text-ink">{kitchen.name}</p>
          <Badge tone={badge.tone} className="mt-1">
            {badge.label}
          </Badge>
        </div>
        {kitchen.verification === "verified" ? (
          <Link href={`/chefs/${kitchen.id}`} className="shrink-0 rounded-sm text-sm font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
            View store
          </Link>
        ) : null}
      </Card>

      {urgent ? (
        <Banner
          tone={urgent.state === "expired" ? "danger" : "attention"}
          title={
            urgent.state === "expired"
              ? `${urgent.def.label} has expired.`
              : `${urgent.def.label.replace(/^Food handler's health/, "Health")} expires ${urgent.daysLeft === 0 ? "today" : `in ${urgent.daysLeft} ${urgent.daysLeft === 1 ? "day" : "days"}`}.`
          }
          action={
            <Link
              href={`/chef/account/documents#${urgent.def.kind}`}
              className="inline-flex min-h-10 items-center rounded-input bg-attention-ink px-4 text-[13px] font-bold text-white outline-none hover:bg-attention-ink/90 focus-visible:ring-2 focus-visible:ring-attention-ink focus-visible:ring-offset-2"
            >
              Renew
            </Link>
          }
        >
          Upload a new one to stay visible.
        </Banner>
      ) : null}

      <section className="flex flex-col gap-2">
        <SectionLabel>Verification</SectionLabel>
        <ListGroup label="Verification documents">
          {states.map(({ def, state, note }) => {
            const l = DOCUMENT_STATE_LABEL[state];
            return (
              <ListRow
                key={def.kind}
                href={`/chef/account/documents#${def.kind}`}
                chevron={false}
                leading={
                  <IconTile size="sm" tone={state === "approved" ? "success" : state === "pending" ? "neutral" : state === "expiring" ? "attention" : "danger"}>
                    {state === "approved" ? <Check strokeWidth={3} /> : state === "pending" ? <Clock /> : state === "rejected" || state === "missing" ? <X /> : <CircleAlert />}
                  </IconTile>
                }
                title={def.kind === "id_card" ? "Identity (NIN)" : def.label}
                subtitle={note ?? undefined}
                trailing={
                  <span className={cn("font-semibold", l.tone === "danger" ? "text-danger" : l.tone === "attention" ? "font-bold text-attention-ink" : "text-muted")}>{l.label}</span>
                }
              />
            );
          })}
        </ListGroup>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>Kitchen settings</SectionLabel>
        <ListGroup label="Kitchen settings">
          <ListRow href="/chef/account/hours" title="Opening hours" trailing={hours ?? "Not set"} />
          <ListRow title="Delivery radius" trailing={maxDeliveryKm ? `Up to ${maxDeliveryKm} km` : "Set by NutriChef"} />
          <ListRow title="Payout account" subtitle={account ? undefined : "Added when your application is approved"} trailing={account ?? "Not set"} />
        </ListGroup>
      </section>

      {session ? <RoleSwitcher session={session} current="chef" /> : null}
      <SignOutButton />
    </main>
  );
}
