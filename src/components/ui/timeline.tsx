import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type TimelineStep = { title: ReactNode; detail?: ReactNode; state: "done" | "current" | "upcoming" };

/**
 * Vertical status steps: order tracking (Confirmed → Prepared → Picked up → Delivered)
 * and the application review screen.
 */
export function Timeline({ steps, className }: { steps: TimelineStep[]; className?: string }) {
  return (
    <ol className={cn("flex flex-col", className)}>
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <li key={i} className="flex gap-3" aria-current={step.state === "current" ? "step" : undefined}>
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "flex size-[26px] shrink-0 items-center justify-center rounded-full",
                  step.state === "done" && "bg-primary text-white",
                  step.state === "current" && "border-2 border-primary bg-card",
                  step.state === "upcoming" && "bg-sunken",
                )}
              >
                {step.state === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                <span className="sr-only">{step.state === "done" ? "Done: " : step.state === "current" ? "Now: " : "Next: "}</span>
              </span>
              {!last ? <span aria-hidden className={cn("my-1 w-0.5 flex-1 min-h-3", step.state === "done" ? "bg-primary" : "bg-border")} /> : null}
            </div>
            <div className={cn("min-w-0 pb-4", last && "pb-0")}>
              <p className={cn("text-sm font-bold", step.state === "upcoming" ? "text-muted" : step.state === "current" ? "text-primary" : "text-ink")}>
                {step.title}
              </p>
              {step.detail ? <p className="text-xs text-muted">{step.detail}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
