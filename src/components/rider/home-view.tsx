import { Zap } from "lucide-react";
import { formatHours, greeting } from "@/lib/rider/core";
import type { RiderHome } from "@/lib/rider/server";
import { formatNaira } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { StatCard, StatRow } from "@/components/ui/stat";
import { OfferSheet } from "./offer-sheet";
import { OnlinePanel } from "./online-panel";

/** Rider · Home: who's online, the status panel, today's numbers, a busy-area tip and any offer. */
export function RiderHomeView({ home, now, notice }: { home: RiderHome; now: Date; notice?: string | null }) {
  const online = home.availability !== "offline";
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      <header className="flex items-center gap-3">
        <Avatar name={home.name} size="lg" tone="dark" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">{greeting(now)}</p>
          <h1 className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">{home.name}</h1>
        </div>
        <Badge tone={online ? "success" : "neutral"} dot>
          {home.activeTripId ? "On a trip" : online ? "Online" : "Offline"}
        </Badge>
      </header>

      {notice ? (
        <Banner tone="info" role="status">
          {notice}
        </Banner>
      ) : null}

      <OnlinePanel availability={home.availability} activeTripId={home.activeTripId} busyArea={home.busyArea?.area ?? null} />

      <StatRow>
        <StatCard value={formatNaira(home.today.earned)} label="Earned today" />
        <StatCard value={home.today.deliveries} label="Deliveries" />
        <StatCard value={formatHours(home.today.hours)} label="Online" />
      </StatRow>

      {home.busyArea ? (
        <Banner tone="attention" icon={<Zap />} title={`Busy area: ${home.busyArea.area}`}>
          {home.busyArea.requests} orders in the last hour
        </Banner>
      ) : null}

      {online && !home.activeTripId ? (
        <p className="px-1 text-xs text-muted">
          Offers last a few seconds and go to the nearest rider, so keep NutriChef open and your location on.
        </p>
      ) : null}

      {home.offer && !home.activeTripId ? <OfferSheet key={home.offer.id} offer={home.offer} vehicle={home.vehicle} now={now} /> : null}
    </main>
  );
}
