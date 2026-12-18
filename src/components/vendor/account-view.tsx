import Link from "next/link";
import { Check, CircleAlert, Clock, X } from "lucide-react";
import { ROLE_FORMS } from "@/lib/applications/core";
import { DOCUMENT_STATE_LABEL, documentState, formatOpeningHours, maskedAccount, type DocumentRecord } from "@/lib/chef/core";
import type { VendorShop } from "@/lib/vendor/server";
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

const VERIFIED_BADGE: Record<VendorShop["verification"], { label: string; tone: "success" | "warning" | "danger" }> = {
  verified: { label: "Verified shop", tone: "success" },
  pending: { label: "Verification pending", tone: "warning" },
  expired: { label: "Verification expired", tone: "danger" },
  suspended: { label: "Paused", tone: "danger" },
  rejected: { label: "Not verified", tone: "danger" },
};

const EVERY_DAY = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Vendor · Account: verification documents, shop settings, switch apps, sign out. */
export function VendorAccountView({
  shop,
  documents,
  payoutAccount,
  session,
  today,
}: {
  shop: VendorShop;
  documents: DocumentRecord[];
  payoutAccount: { bankName: string | null; accountNumber: string } | null;
  session: Session | null;
  today: Date;
}) {
  const badge = VERIFIED_BADGE[shop.verification];
  const states = ROLE_FORMS.fruit_and_blend.documents.map((def) => ({ def, ...documentState(documents.filter((d) => d.kind === def.kind), today) }));
  const urgent = states.find((s) => s.def.expires && (s.state === "expiring" || s.state === "expired"));
  const hours = formatOpeningHours(EVERY_DAY, shop.openingTime, shop.closingTime);
  const account = payoutAccount ? maskedAccount(payoutAccount.accountNumber, null) : null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Account</h1>

      <Card padding="lg" className="flex items-center gap-3.5">
        <Avatar name={shop.name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-extrabold text-ink">{shop.name}</p>
          <Badge tone={badge.tone} className="mt-1">
            {badge.label}
          </Badge>
        </div>
        {shop.verification === "verified" ? (
          <Link href={`/fruit-and-blend/${shop.id}`} className="shrink-0 rounded-sm text-sm font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
            View shop
          </Link>
        ) : null}
      </Card>

      {urgent ? (
        <Banner
          tone={urgent.state === "expired" ? "danger" : "attention"}
          href={`/vendor/account/documents#${urgent.def.kind}`}
          title={
            urgent.state === "expired"
              ? `${urgent.def.label} has expired.`
              : `Health certificate expires ${urgent.daysLeft === 0 ? "today" : `in ${urgent.daysLeft} ${urgent.daysLeft === 1 ? "day" : "days"}`}.`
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
                href={`/vendor/account/documents#${def.kind}`}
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
        <SectionLabel>Shop settings</SectionLabel>
        <ListGroup label="Shop settings">
          <ListRow href="/vendor/account/hours" title="Opening hours" trailing={hours ?? "Not set"} />
          <ListRow
            href="/vendor/products/build-your-own"
            title="Build your own blend"
            trailing={shop.customBlendPrice === null ? "Off" : `From ${formatNaira(shop.customBlendPrice)}`}
          />
          <ListRow title="Payout account" subtitle={account ? undefined : "Added when your application is approved"} trailing={account ?? "Not set"} />
        </ListGroup>
      </section>

      {session ? <RoleSwitcher session={session} current="fruit_and_blend" /> : null}
      <SignOutButton />
    </main>
  );
}
