import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { whenLabel } from "@/lib/dietitian/core";
import type { ChatSummary } from "@/lib/messages/server";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

const KIND: Record<ChatSummary["partnerType"], string> = { dietitian: "Dietitian", chef: "Chef", fruit_and_blend: "Fruit & Blend" };

/** Customer · Messages: chats with their dietitians (and later chefs). */
export function ChatsView({ chats, now }: { chats: ChatSummary[]; now: Date }) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Messages</h1>
      {chats.length ? (
        <ul className="flex flex-col gap-2.5">
          {chats.map((c) => (
            <li key={c.id}>
              <Link
                href={`/messages/${c.id}`}
                className="flex min-h-[64px] items-center gap-3 rounded-card-lg border border-border bg-card px-4 py-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Avatar name={c.partnerName} tone="mint" shape={c.partnerType === "dietitian" ? "rounded" : "circle"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[15px] font-bold text-ink">{c.partnerName}</span>
                    {c.lastAt ? <span className="shrink-0 text-[11px] text-muted">{whenLabel(new Date(c.lastAt), now)}</span> : null}
                  </span>
                  <span className="block truncate text-xs text-muted">{c.preview ?? `${KIND[c.partnerType]} · say hello`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          Icon={MessageSquare}
          title="No messages yet"
          actions={
            <ButtonLink href="/dietitians" block>
              Book a dietitian
            </ButtonLink>
          }
        >
          When you book a dietitian, your private chat with them opens here.
        </EmptyState>
      )}
    </main>
  );
}
