import Link from "next/link";
import { Bike, ChevronRight } from "lucide-react";
import { clockTime, shortWhen } from "@/lib/chef/core";
import { formatKm, type DeliveryStatus } from "@/lib/rider/core";
import type { TripSummary } from "@/lib/rider/server";
import { formatNaira } from "@/lib/format";
import { Badge, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/list";

const STATUS: Partial<Record<DeliveryStatus, { label: string; tone: Tone }>> = {
  rider_assigned: { label: "To kitchen", tone: "warning" },
  picked_up: { label: "On the way", tone: "success" },
  on_the_way: { label: "On the way", tone: "success" },
  delivered: { label: "Delivered", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

/** Rider · Trips: current and past deliveries. */
export function TripsView({ trips, now }: { trips: TripSummary[]; now: Date }) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Trips</h1>
      {trips.length ? (
        <ul className="flex flex-col gap-2">
          {trips.map((t) => {
            const s = STATUS[t.status] ?? { label: "Closed", tone: "neutral" as Tone };
            const when = t.deliveredAt ?? t.acceptedAt;
            const live = t.status === "rider_assigned" || t.status === "picked_up" || t.status === "on_the_way";
            return (
              <li key={t.id}>
                <Link
                  href={`/rider/trip/${t.id}`}
                  className="flex items-center gap-3 rounded-card border border-border bg-card px-3.5 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <IconTile tone={live ? "success" : "neutral"}>
                    <Bike />
                  </IconTile>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink">
                      #{t.orderNumber}
                      {t.dropArea ? ` · ${t.dropArea}` : ""}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {t.kitchenName}
                      {when ? ` · ${shortWhen(new Date(when), now)}, ${clockTime(new Date(when))}` : ""}
                      {t.distanceKm != null ? ` · ${formatKm(t.distanceKm)}` : ""}
                    </span>
                  </span>
                  {t.status === "delivered" && t.fee != null ? (
                    <span className="shrink-0 text-sm font-extrabold tabular-nums text-primary">{formatNaira(t.fee, { sign: true })}</span>
                  ) : (
                    <Badge tone={s.tone}>{s.label}</Badge>
                  )}
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState Icon={Bike} title="No trips yet">
          Go online on Home. Deliveries you accept show here.
        </EmptyState>
      )}
    </main>
  );
}
