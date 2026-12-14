"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setDishAvailable, setOpen } from "@/lib/chef/actions";
import { cn } from "@/lib/cn";
import { Switch } from "@/components/ui/controls";

/** Green "You're open for orders" card with the open/closed switch (canvas: Chef · Today). */
export function OpenSwitch({ open, area }: { open: boolean; area: string | null }) {
  const [shown, setShown] = useOptimistic(open);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <section
      aria-label="Kitchen status"
      className={cn("flex flex-col gap-1 rounded-card-lg px-4 py-3.5", shown ? "bg-primary text-white" : "border border-border bg-card text-ink")}
    >
      <Switch
        checked={shown}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          start(async () => {
            setError(null);
            setShown(next);
            const result = await setOpen(next);
            if (!result.ok) setError(result.message);
          });
        }}
        label={<span className={cn("text-base font-extrabold", shown ? "text-white" : "text-ink")}>{shown ? "You're open for orders" : "You're closed"}</span>}
        description={
          <span className={shown ? "text-[#dcefe4]" : "text-muted"}>
            {shown
              ? `Customers${area ? ` near ${area}` : ""} can order now`
              : "Customers can only schedule orders for later. Switch on when you're ready to cook."}
          </span>
        }
        onDark={shown}
      />
      {error ? (
        <p role="alert" className={cn("text-xs font-semibold", shown ? "text-white" : "text-danger")}>
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** Availability switch on a menu row. Off reads "Sold out today" on the row. */
export function DishSwitch({ dishId, name, available }: { dishId: string; name: string; available: boolean }) {
  const [shown, setShown] = useOptimistic(available);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <Switch
        hideLabel
        label={`${name} available today`}
        checked={shown}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          start(async () => {
            setError(null);
            setShown(next);
            const result = await setDishAvailable(dishId, next);
            if (!result.ok) setError(result.message);
          });
        }}
      />
      {error ? (
        <p role="alert" className="max-w-32 text-right text-[11px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
