"use client";

import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { SendHorizontal } from "lucide-react";
import { BLOCKED_NOTE, MAX_MESSAGE, looksLikeContactDetails, planHeadline } from "@/lib/dietitian/core";
import { lagosDayKey, formatTime } from "@/lib/consultations/core";
import { whenLabel } from "@/lib/dietitian/core";
import type { ChatMessage } from "@/lib/dietitian/server";
import { sendChatMessage } from "@/lib/messages/actions";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { ChatBubble, ChatDivider, ChatThread } from "@/components/ui/chat";
import { buttonClasses } from "@/components/ui/button";

export type ChatSuggestion = { label: string; href?: string; text?: string };

/**
 * Messages with a day marker, meal plan cards, and the composer. Used by the dietitian's patient
 * chat and the patient's chat with their dietitian. The page refreshes itself (LiveRefresh) to pick
 * up new messages.
 */
export function ChatPanel({
  threadId,
  messages,
  active,
  planHrefPrefix,
  suggestions = [],
  emptyText,
  now,
}: {
  threadId: string;
  messages: ChatMessage[];
  active: boolean;
  /** "View plan" goes to this prefix plus the plan id. */
  planHrefPrefix: string;
  suggestions?: ChatSuggestion[];
  emptyText: string;
  now: Date;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, startSend] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function send() {
    const body = text.trim();
    if (!body || sending) return;
    setError(null);
    setNotice(null);
    startSend(async () => {
      const result = await sendChatMessage(threadId, body);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setText("");
      if (result.blocked) setNotice(BLOCKED_NOTE);
    });
  }

  const warn = text.trim() && looksLikeContactDetails(text);

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 px-5 pt-3 pb-4">
        {messages.length ? (
          <ChatThread>
            {messages.map((m, i) => {
              const at = new Date(m.createdAt);
              const newDay = i === 0 || lagosDayKey(new Date(messages[i - 1].createdAt)) !== lagosDayKey(at);
              return (
                <Fragment key={m.id}>
                  {newDay ? <ChatDivider>{whenLabel(at, now)}</ChatDivider> : null}
                  {m.plan ? (
                    <PlanCard plan={m.plan} href={`${planHrefPrefix}${m.plan.id}`} mine={m.mine} />
                  ) : (
                    <ChatBubble from={m.mine ? "out" : "in"} time={formatTime(at)} className={m.status === "blocked" ? "opacity-60" : undefined}>
                      {m.body}
                      {m.status === "blocked" ? <span className="mt-1 block text-[11px] font-semibold">Not sent · contact details</span> : null}
                    </ChatBubble>
                  )}
                </Fragment>
              );
            })}
          </ChatThread>
        ) : (
          <p className="mt-8 text-center text-sm text-muted">{emptyText}</p>
        )}
        <div ref={end} />
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2.5 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {notice ? (
          <Banner tone="attention" role="status">
            {notice}
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
        {active ? (
          <>
            {suggestions.length ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
                {suggestions.map((s) =>
                  s.href ? (
                    <Link key={s.label} href={s.href} className={pill}>
                      {s.label}
                    </Link>
                  ) : (
                    <button
                      key={s.label}
                      type="button"
                      className={pill}
                      onClick={() => {
                        setText(s.text ?? "");
                        input.current?.focus();
                      }}
                    >
                      {s.label}
                    </button>
                  ),
                )}
              </div>
            ) : null}
            <form
              className="flex items-end gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <label htmlFor="chat-message" className="sr-only">
                Message
              </label>
              <textarea
                id="chat-message"
                ref={input}
                rows={1}
                value={text}
                maxLength={MAX_MESSAGE}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder="Write a message"
                aria-describedby={warn ? "chat-warn" : undefined}
                className="max-h-32 min-h-12 flex-1 resize-none rounded-input border border-border bg-background px-4 py-3 text-sm text-ink outline-none placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                aria-busy={sending}
                aria-label="Send"
                className="flex size-12 shrink-0 items-center justify-center rounded-input bg-primary text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
              >
                <SendHorizontal className="size-5" aria-hidden />
              </button>
            </form>
            {warn ? (
              <p id="chat-warn" className="text-xs text-attention-ink">
                Phone numbers and emails can&apos;t be shared in chat. This message won&apos;t be delivered.
              </p>
            ) : null}
          </>
        ) : (
          <p className="py-2 text-center text-sm text-muted">This chat is closed.</p>
        )}
      </div>
    </div>
  );
}

const pill =
  "inline-flex min-h-9 shrink-0 items-center rounded-full border border-border bg-card px-3.5 text-[13px] font-semibold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary";

function PlanCard({ plan, href, mine }: { plan: NonNullable<ChatMessage["plan"]>; href: string; mine: boolean }) {
  return (
    <div className={cn("w-[82%] rounded-card-lg border border-border bg-card p-3.5", mine ? "self-end" : "self-start")}>
      <p className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">{mine ? "Meal plan sent" : "Meal plan from your dietitian"}</p>
      <p className="mt-1 text-[15px] font-extrabold text-ink">{planHeadline(plan.title, plan.calories)}</p>
      <p className="mt-1 text-xs text-muted">
        {plan.meals} {plan.meals === 1 ? "meal" : "meals"} a day. Patients can order meals like these from NutriChef chefs.
      </p>
      <Link href={href} className={buttonClasses({ variant: "secondary", size: "md", block: true, className: "mt-3 border-0 bg-mint text-primary" })}>
        View plan
      </Link>
    </div>
  );
}
