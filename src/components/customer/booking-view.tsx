"use client";

import { useState, useTransition } from "react";
import { CalendarX, Info } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { bookConsultation } from "@/lib/consultations/actions";
import { formatSlot, groupSlotsByDay } from "@/lib/consultations/core";
import type { BookingData } from "@/lib/consultations/server";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TopBar, BottomActionBar } from "@/components/ui/top-bar";
import { cn } from "@/lib/cn";
import { DietitianCard } from "./dietitian-card";

/**
 * "Book a dietitian" (canvas), step two: the dietitian, a row of days, the open times for the
 * chosen day, and the book button. The database checks the time is still free and sets the price.
 */
export function BookingView({ data, checkoutReference }: { data: BookingData; checkoutReference: string }) {
  const { dietitian, payments, bookingsPaused } = data;
  const days = groupSlotsByDay(data.slots);
  const [dayKey, setDayKey] = useState(days[0]?.key ?? null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booking, startBooking] = useTransition();

  const day = days.find((d) => d.key === dayKey) ?? days[0] ?? null;
  // A time that has just been taken disappears on refresh; drop it if so.
  const chosen = startsAt && day?.slots.some((s) => s.startsAt === startsAt) ? startsAt : null;
  const bookable = dietitian.acceptingBookings && dietitian.fee !== null && payments.available && !bookingsPaused;

  function book() {
    if (!chosen || dietitian.fee === null) return;
    setError(null);
    startBooking(async () => {
      const result = await bookConsultation({
        dietitianId: dietitian.id,
        startsAt: chosen,
        checkoutReference,
        expectedTotal: data.total,
      });
      if (result && !result.ok) {
        setError(result.message);
        if (result.refreshed) setStartsAt(null);
      }
    });
  }

  return (
    <main className="flex flex-1 flex-col pb-32">
      <TopBar title="Book a dietitian" backHref="/dietitians" />
      <div className="flex flex-col gap-5 px-5">
        <DietitianCard dietitian={dietitian} headingLevel="h2" />
        {dietitian.bio ? <p className="-mt-2 px-1 text-[13px] leading-relaxed text-muted">{dietitian.bio}</p> : null}

        {!dietitian.acceptingBookings || dietitian.fee === null ? (
          <Banner tone="attention">This dietitian isn&apos;t taking bookings right now. Please choose another.</Banner>
        ) : !days.length ? (
          <EmptyState
            Icon={CalendarX}
            title="No free times in the next two weeks"
            actions={
              <ButtonLink href="/dietitians" variant="secondary" block>
                See other dietitians
              </ButtonLink>
            }
          >
            Their calendar is full. Try another dietitian or check back later.
          </EmptyState>
        ) : (
          <>
            <section className="flex flex-col gap-2.5">
              <h2 className="text-[15px] font-extrabold text-ink">Choose a day</h2>
              <div role="radiogroup" aria-label="Day" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {days.map((d) => {
                  const selected = d.key === day?.key;
                  return (
                    <button
                      key={d.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${d.weekday} ${d.dayNum} ${d.month}, ${d.slots.length} ${d.slots.length === 1 ? "time" : "times"}`}
                      onClick={() => {
                        setDayKey(d.key);
                        setStartsAt(null);
                        setError(null);
                      }}
                      className={cn(
                        "flex h-16 w-[60px] shrink-0 flex-col items-center justify-center rounded-input border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                        selected ? "border-primary bg-primary text-white" : "border-border bg-card text-ink hover:bg-background",
                      )}
                    >
                      <span className={cn("text-xs", selected ? "text-white/80" : "text-muted")}>{d.weekday}</span>
                      <span className="text-lg font-extrabold tabular-nums">{d.dayNum}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className="text-[15px] font-extrabold text-ink">Available times</h2>
              <div role="radiogroup" aria-label="Time" className="grid grid-cols-3 gap-2">
                {day?.slots.map((s) => {
                  const selected = s.startsAt === chosen;
                  return (
                    <button
                      key={s.startsAt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setStartsAt(s.startsAt);
                        setError(null);
                      }}
                      className={cn(
                        "h-11 rounded-input border text-sm font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                        selected ? "border-2 border-primary bg-mint text-primary" : "border-border bg-card text-ink hover:bg-background",
                      )}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <Banner tone="attention" icon={<Info />}>
              Consultations happen by chat in the app for now. Voice and video are coming soon.
            </Banner>
            {data.serviceFee > 0 ? (
              <p className="px-1 text-[13px] text-muted">
                {formatNaira(dietitian.fee ?? 0)} consultation + {formatNaira(data.serviceFee)} service fee = {formatNaira(data.total)}
              </p>
            ) : null}
            {payments.available && payments.isTest ? (
              <Banner tone="info" title="Test mode.">
                Payments aren&apos;t connected yet, so this books a test consultation and no money is taken.
              </Banner>
            ) : null}
            {!payments.available ? <Banner tone="attention">{payments.reason}</Banner> : null}
            {bookingsPaused ? <Banner tone="attention">Bookings are paused for a short while. Please try again later.</Banner> : null}
          </>
        )}

        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
      </div>

      {days.length && dietitian.acceptingBookings && dietitian.fee !== null ? (
        <BottomActionBar>
          <Button size="xl" block onClick={book} loading={booking} disabled={!chosen || !bookable}>
            {chosen ? `Book ${formatSlot(new Date(chosen))}` : "Pick a time"}
          </Button>
        </BottomActionBar>
      ) : null}
    </main>
  );
}
