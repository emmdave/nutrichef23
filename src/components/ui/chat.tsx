import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * One chat message. "out" = sent by the person using the app (green, right);
 * "in" = from the other side (white, left). Used by dietitian chat and Nutri.
 */
export function ChatBubble({ from, time, children, className }: { from: "in" | "out"; time?: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "max-w-[80%] px-3 py-2.5 text-[13px] leading-[1.45] break-words",
        from === "out"
          ? "self-end rounded-[16px_16px_4px_16px] bg-primary text-white"
          : "self-start rounded-[16px_16px_16px_4px] border border-border bg-card text-ink",
        className,
      )}
    >
      {children}
      {time ? <span className="mt-1 block text-[10px] opacity-70">{time}</span> : null}
    </div>
  );
}

/** Centered day marker between messages: "Today, 11:30 AM". */
export function ChatDivider({ children }: { children: ReactNode }) {
  return (
    <p className="self-center rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-muted">{children}</p>
  );
}

/** Column that stacks ChatBubbles with the right alignment. */
export function ChatThread({ children, className, label = "Messages" }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div role="log" aria-label={label} className={cn("flex flex-col gap-2.5", className)}>
      {children}
    </div>
  );
}
