import Link from "next/link";
import { CircleCheck, Navigation, Phone, Store } from "lucide-react";
import { clockTime } from "@/lib/chef/core";
import { areaOf, navigateUrl, roadKm, telHref, tripPhase, tripStep, TRIP_STEP_LABELS } from "@/lib/rider/core";
import type { RiderTrip } from "@/lib/rider/server";
import { routeProgress, travelMinutes } from "@/lib/tracking/core";
import { formatNaira } from "@/lib/format";
import { Banner } from "@/components/ui/banner";
import { ButtonLink, iconButtonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StepBars } from "@/components/ui/progress";
import { TrackingMap } from "@/components/customer/tracking-map";
import { TripActions } from "./trip-actions";

/** Rider · Active trip: map, the 3-step bar, where to go next, the order and how to finish it. */
export function TripView({ trip, reported = false }: { trip: RiderTrip; reported?: boolean }) {
  const phase = tripPhase(trip.status);

  if (phase === "done" || phase === "closed") {
    return (
      <main className="flex flex-1 flex-col px-5 pt-10">
        <EmptyState
          Icon={CircleCheck}
          title={phase === "done" ? `Delivered #${trip.orderNumber}` : `#${trip.orderNumber} is no longer yours`}
          actions={
            <>
              <ButtonLink href="/rider" block>
                Back to Home
              </ButtonLink>
              {phase === "done" ? (
                <ButtonLink href="/rider/earnings" variant="secondary" block>
                  Earnings
                </ButtonLink>
              ) : null}
            </>
          }
        >
          {phase === "done"
            ? `${formatNaira(trip.fee)} was added to your balance${trip.deliveredAt ? ` at ${clockTime(new Date(trip.deliveredAt))}` : ""}.`
            : "This delivery was cancelled or passed to another rider."}
        </EmptyState>
      </main>
    );
  }

  const toKitchen = phase === "to_kitchen";
  const target = toKitchen ? trip.kitchen.position : trip.customer.position;
  const targetAddress = toKitchen ? trip.kitchen.address : trip.customer.address;
  const km = roadKm(trip.rider.position, target, trip.roadMultiplier);
  const mins = km != null ? travelMinutes(km, trip.rider.vehicle) : null;
  const nav = navigateUrl(target, targetAddress);
  const call = toKitchen ? telHref(trip.kitchen.phone) : telHref(trip.customer.phone);
  const title = toKitchen ? trip.kitchen.name : [trip.customer.firstName ?? "Customer", areaOf(trip.customer.address)].filter(Boolean).join(", ");
  const progress = toKitchen ? 0 : routeProgress("picked_up", { rider: trip.rider.position, pickup: trip.kitchen.position, destination: trip.customer.position });

  return (
    <main className="flex flex-1 flex-col">
      <div className="relative h-[34vh] min-h-48 shrink-0" aria-hidden>
        <TrackingMap progress={progress} showRider className="absolute inset-0" />
      </div>
      <section className="relative -mt-6 flex flex-1 flex-col gap-4 rounded-t-[28px] bg-card px-5 pt-5 pb-8">
        <StepBars total={3} current={tripStep(phase)} labels={TRIP_STEP_LABELS} />

        {trip.isTest ? (
          <Banner tone="info">
            <strong className="font-bold">Test order.</strong> No money changes hands.
          </Banner>
        ) : null}
        {reported ? (
          <Banner tone="tip" role="status">
            Thanks. Support has your report and will call you if needed.
          </Banner>
        ) : null}

        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold tracking-[0.08em] text-orange uppercase">
              {toKitchen ? "Pick up" : "Deliver"}
              {mins != null ? ` · ${mins} min away` : ""}
            </p>
            <h1 className="mt-0.5 text-[22px] leading-tight font-extrabold tracking-[-0.01em] text-ink">{title}</h1>
            {targetAddress ? <p className="mt-0.5 text-[13px] text-muted">{targetAddress}</p> : null}
          </div>
          {nav ? (
            <ButtonLink href={nav} target="_blank" rel="noopener noreferrer" variant="dark" size="md" icon={<Navigation className="size-4" aria-hidden />}>
              Navigate
            </ButtonLink>
          ) : null}
        </div>

        {!toKitchen && (trip.customer.landmark || trip.customer.instructions) ? (
          <p className="rounded-card bg-warning-soft px-3.5 py-2.5 text-[13px] text-warning-ink">
            {[trip.customer.landmark && `Landmark: ${trip.customer.landmark}`, trip.customer.instructions].filter(Boolean).join(" · ")}
          </p>
        ) : null}

        <div className="flex items-center gap-3 rounded-card bg-background px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-input bg-mint text-primary" aria-hidden>
            <Store className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-ink">
              #{trip.orderNumber} · {trip.itemCount} {trip.itemCount === 1 ? "item" : "items"}
            </p>
            <p className="truncate text-xs text-muted">
              From {trip.kitchen.name}
              {trip.pickedUpAt ? ` · picked up ${clockTime(new Date(trip.pickedUpAt))}` : ` · you earn ${formatNaira(trip.fee)}`}
            </p>
          </div>
          {call ? (
            <a href={call} aria-label={toKitchen ? "Call the kitchen" : "Call the customer"} title={toKitchen ? "Call the kitchen" : "Call the customer"} className={iconButtonClasses({ tone: "outline" })}>
              <Phone className="size-5" aria-hidden />
            </a>
          ) : null}
        </div>

        <TripActions requestId={trip.id} orderId={trip.orderId} orderNumber={trip.orderNumber} phase={phase} />

        <Link
          href={`/rider/trip/${trip.id}/problem`}
          className="mx-auto mt-1 rounded-input px-3 py-2 text-sm font-bold text-danger outline-none hover:bg-danger-soft focus-visible:ring-2 focus-visible:ring-primary"
        >
          Report a problem
        </Link>
      </section>
    </main>
  );
}
