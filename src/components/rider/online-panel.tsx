"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bike, LoaderCircle, Moon } from "lucide-react";
import { setOnline } from "@/lib/rider/actions";
import type { Availability } from "@/lib/rider/core";
import { cn } from "@/lib/cn";
import { currentPosition } from "./location";

/** The big status panel on rider Home (canvas: "Looking for deliveries…" with Go offline). */
export function OnlinePanel({
  availability,
  activeTripId,
  busyArea,
}: {
  availability: Availability;
  activeTripId: string | null;
  busyArea: string | null;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const online = availability !== "offline";

  function toggle() {
    start(async () => {
      setError(null);
      // Ask for the position only when going online; it's what makes offers come from nearby.
      const position = online ? null : await currentPosition();
      const result = await setOnline(!online, position);
      if (!result.ok) setError(result.message);
    });
  }

  const onTrip = Boolean(activeTripId);
  const title = onTrip ? "You're on a delivery" : online ? "Looking for deliveries…" : "You're offline";
  const body = onTrip
    ? "Finish it to get your next offer."
    : online
      ? busyArea
        ? `Stay near ${busyArea} for faster offers`
        : "Keep this screen open. Offers appear here."
      : "Go online when you're ready to ride.";

  return (
    <section
      aria-labelledby="rider-status"
      className={cn(
        "flex flex-col items-center gap-3 rounded-hero px-5 py-6 text-center",
        online ? "bg-primary text-white" : "border border-border bg-card text-ink",
      )}
    >
      <span
        aria-hidden
        className={cn("flex size-[120px] items-center justify-center rounded-full", online ? "bg-[#1e7350]" : "bg-sunken")}
      >
        <span className={cn("flex size-[88px] items-center justify-center rounded-full", online ? "bg-bright-green text-ink" : "bg-card text-muted")}>
          {online ? <Bike className={cn("size-9", !onTrip && "motion-safe:animate-pulse")} /> : <Moon className="size-8" />}
        </span>
      </span>
      <div>
        <h2 id="rider-status" className="text-[19px] font-extrabold" aria-live="polite">
          {title}
        </h2>
        <p className={cn("mt-1 text-[13px]", online ? "text-[#dcefe4]" : "text-muted")}>{body}</p>
      </div>
      {onTrip ? (
        <Link
          href={`/rider/trip/${activeTripId}`}
          className="flex min-h-12 items-center justify-center rounded-button bg-bright-green px-6 text-sm font-bold text-[#0b2a1c] outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Open trip
        </Link>
      ) : (
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-busy={pending || undefined}
          className={cn(
            "flex min-h-12 items-center justify-center gap-2 rounded-button px-6 text-sm font-bold outline-none focus-visible:ring-2 disabled:opacity-60",
            online
              ? "border border-white/40 text-white hover:bg-white/10 focus-visible:ring-white"
              : "bg-primary text-white hover:bg-primary/90 focus-visible:ring-primary focus-visible:ring-offset-2",
          )}
        >
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {online ? "Go offline" : "Go online"}
        </button>
      )}
      {error ? (
        <p role="alert" className={cn("text-xs font-semibold", online ? "text-white" : "text-danger")}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
