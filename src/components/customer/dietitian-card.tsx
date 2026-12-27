import type { ReactNode } from "react";
import { ShieldCheck, Star } from "lucide-react";
import { formatNaira } from "@/lib/format";
import type { DietitianSummary } from "@/lib/consultations/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

/**
 * The dietitian card from "Book a dietitian": initials badge, name and credentials, specialty,
 * "Licence verified", then Session and Fee boxes. Only verified, licensed dietitians reach it.
 */
export function DietitianCard({ dietitian, footer, headingLevel = "h2" }: { dietitian: DietitianSummary; footer?: ReactNode; headingLevel?: "h1" | "h2" }) {
  const Heading = headingLevel;
  return (
    <Card padding="lg" className="flex flex-col gap-3.5">
      <div className="flex items-start gap-3.5">
        <Avatar name={dietitian.name} size="xl" tone="mint" shape="rounded" />
        <div className="min-w-0 flex-1">
          <Heading className="text-[17px] leading-snug font-extrabold text-ink">{dietitian.title}</Heading>
          {dietitian.specialtyLine ? <p className="truncate text-[13px] text-muted">{dietitian.specialtyLine}</p> : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="success" icon={<ShieldCheck className="size-3" aria-hidden />}>
              Licence verified
            </Badge>
            {dietitian.rating !== null && dietitian.reviewCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                <Star className="size-3.5 fill-orange text-orange" aria-hidden />
                {dietitian.rating.toFixed(1)}
                <span className="font-normal text-muted">({dietitian.reviewCount})</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2.5">
        <Fact label="Session" value={`Chat · ${dietitian.durationMins} min`} />
        <Fact label="Fee" value={dietitian.fee === null ? "Not set" : formatNaira(dietitian.fee)} />
      </dl>
      {footer}
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-input bg-background px-3 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="text-[15px] font-extrabold tabular-nums text-ink">{value}</dd>
    </div>
  );
}
