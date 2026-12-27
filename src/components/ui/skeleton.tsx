import { cn } from "@/lib/cn";

/** Grey placeholder block shown while content loads (use for waits over about a second). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-input bg-border/50 motion-reduce:animate-none", className)} />;
}
