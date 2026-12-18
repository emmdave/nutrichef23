"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setAcceptingBookings } from "@/lib/dietitian/actions";
import { Switch } from "@/components/ui/controls";

/** "Taking new bookings": off hides the dietitian's open times; existing bookings stay. */
export function AcceptingSwitch({ on }: { on: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <Switch
        label="Taking new bookings"
        description={value ? "Patients can book your open times." : "Paused. Booked sessions still go ahead."}
        checked={value}
        onChange={(e) => {
          const next = e.target.checked;
          setError(null);
          start(async () => {
            setValue(next);
            const r = await setAcceptingBookings(next);
            if (!r.ok) setError(r.message);
          });
        }}
      />
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
