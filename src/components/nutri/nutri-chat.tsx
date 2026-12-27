"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CalendarDays, MessageCircleQuestion, ScanLine, SendHorizontal, UtensilsCrossed } from "lucide-react";
import { MAX_QUESTION } from "@/lib/nutri/core";
import type { NutriMessage } from "@/lib/nutri/server";
import type { DietitianSummary } from "@/lib/consultations/server";
import { askNutri } from "@/lib/nutri/actions";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { buttonClasses, iconButtonClasses } from "@/components/ui/button";
import { DietitianReferral, Disclaimer, MyBubble, NutriBubble, TurnsLine, UrgentNote } from "./parts";

export type NutriWelcome = {
  firstName: string | null;
  /** Goal labels, joined: "Lose weight, eat healthier". Null when no goals are saved. */
  goals: string | null;
  avoided: string | null;
  target: number | null;
};

type Action = (question: string) => Promise<{ ok: true } | { ok: false; message: string }>;

/**
 * Nutri's main screen (canvas: Nutri welcome + Ask Nutri a question): the welcome, quick actions,
 * the conversation and the composer. The page re-renders after each answer (the action refreshes).
 */
export function NutriChat({
  welcome,
  messages,
  dietitian,
  conditionGoal,
  turnsLine,
  canAsk,
  action = askNutri,
}: {
  welcome: NutriWelcome;
  messages: NutriMessage[];
  /** Suggested on referral cards. */
  dietitian: DietitianSummary | null;
  conditionGoal: string | null;
  turnsLine: string | null;
  canAsk: boolean;
  action?: Action;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sending, start] = useTransition();
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length || pending) end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  function send(question: string) {
    const body = question.trim();
    if (!body || sending) return;
    setError(null);
    setPending(body);
    setText("");
    start(async () => {
      const result = await action(body);
      setPending(null);
      if (!result.ok) {
        setError(result.message);
        setText(body);
        return;
      }
      router.refresh();
    });
  }

  const hasProfile = welcome.goals !== null;

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 pb-5" role="log" aria-label="Chat with Nutri">
        <NutriBubble>
          {welcome.firstName ? `Welcome, ${welcome.firstName}! ` : "Welcome! "}I&apos;m Nutri. I&apos;ll help you eat well with meals from NutriChef chefs.
        </NutriBubble>

        {hasProfile && !confirmed ? (
          <NutriBubble wide className="flex flex-col gap-2">
            <span>From your setup, here&apos;s what I know. Is this still right?</span>
            <dl className="rounded-input bg-background px-3 py-1 text-[13px]">
              <Row label="Goal" value={welcome.goals || "Not set"} first />
              <Row label="You avoid" value={welcome.avoided || "Nothing"} />
              <Row label="Daily target" value={welcome.target ? `about ${welcome.target.toLocaleString("en-NG")} kcal` : "Add your details"} />
            </dl>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmed(true)} className={buttonClasses({ variant: "primary", size: "md", className: "flex-1" })}>
                Yes, that&apos;s me
              </button>
              <Link href="/profile/health" className={buttonClasses({ variant: "secondary", size: "md", className: "flex-1" })}>
                Change goals
              </Link>
            </div>
          </NutriBubble>
        ) : null}
        {!hasProfile ? (
          <NutriBubble wide className="flex flex-col gap-2">
            <span>Tell me your goals and the foods you avoid, and my tips and plans will fit you better.</span>
            <Link href="/onboarding/goals" className={buttonClasses({ variant: "secondary", size: "md", block: true })}>
              Set my goals
            </Link>
          </NutriBubble>
        ) : null}
        {conditionGoal ? (
          <NutriBubble wide>
            <DietitianReferral dietitian={dietitian} goal={conditionGoal} />
          </NutriBubble>
        ) : null}

        <NutriBubble>What can I help with today?</NutriBubble>
        <div className="grid grid-cols-2 gap-2">
          <QuickAction href="/nutri/scan" Icon={ScanLine}>Scan my food</QuickAction>
          <QuickAction href="/nutri/plan" Icon={CalendarDays}>Plan my meals</QuickAction>
          <QuickAction onClick={() => send("What should I eat now?")} disabled={!canAsk || sending} Icon={UtensilsCrossed}>
            What should I eat now?
          </QuickAction>
          <QuickAction onClick={() => input.current?.focus()} disabled={!canAsk} Icon={MessageCircleQuestion}>
            Ask a question
          </QuickAction>
        </div>

        {messages.map((m) =>
          m.role === "user" ? (
            <MyBubble key={m.id}>{m.content}</MyBubble>
          ) : (
            <AssistantMessage key={m.id} message={m} dietitian={dietitian} goal={conditionGoal} />
          ),
        )}
        {pending ? (
          <>
            <MyBubble>{pending}</MyBubble>
            <NutriBubble className="text-muted">
              <span role="status">Nutri is thinking…</span>
            </NutriBubble>
          </>
        ) : null}
        <div ref={end} />
      </div>

      <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-card px-3.5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <Link href="/nutri/scan" aria-label="Send a food photo" title="Send a food photo" className={iconButtonClasses({ tone: "outline", className: "border-0 bg-sunken" })}>
            <Camera className="size-5" aria-hidden />
          </Link>
          <label htmlFor="nutri-question" className="sr-only">
            Message Nutri
          </label>
          <textarea
            id="nutri-question"
            ref={input}
            rows={1}
            value={text}
            disabled={!canAsk}
            maxLength={MAX_QUESTION}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            placeholder="Ask Nutri anything about food"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-[14px] border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canAsk || !text.trim() || sending}
            aria-busy={sending}
            aria-label="Send"
            title="Send"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-primary text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <SendHorizontal className="size-5" aria-hidden />
          </button>
        </form>
        <TurnsLine text={turnsLine} />
        <Disclaimer />
      </div>
    </div>
  );
}

function Row({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-2.5 py-1.5", !first && "border-t border-[#F0EEE9]")}>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  );
}

const quickClasses =
  "flex min-h-[58px] items-center gap-2.5 rounded-card-lg border border-border bg-card p-3 text-left text-[13px] font-bold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

function QuickAction({
  href,
  onClick,
  disabled,
  Icon,
  children,
}: {
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  Icon: typeof ScanLine;
  children: React.ReactNode;
}) {
  const icon = (
    <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-mint text-primary">
      <Icon className="size-[18px]" />
    </span>
  );
  return href ? (
    <Link href={href} className={quickClasses}>
      {icon}
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} className={quickClasses}>
      {icon}
      {children}
    </button>
  );
}

function AssistantMessage({ message, dietitian, goal }: { message: NutriMessage; dietitian: DietitianSummary | null; goal: string | null }) {
  if (message.kind === "scan" || message.kind === "plan") {
    const href = message.kind === "scan" ? `/nutri/scan${message.linkId ? `?id=${message.linkId}` : ""}` : "/nutri/plan";
    return (
      <NutriBubble className="flex flex-col gap-2">
        <span className="line-clamp-4">{message.content}</span>
        <Link href={href} className="text-[13px] font-bold text-primary underline-offset-4 hover:underline">
          {message.kind === "scan" ? "View scan" : "View plan"}
        </Link>
      </NutriBubble>
    );
  }
  return (
    <NutriBubble wide={message.referToDietitian || message.urgent} className="flex flex-col gap-2.5">
      {message.urgent ? <UrgentNote /> : null}
      <span className="whitespace-pre-line">{message.reply}</span>
      {message.tips.length ? (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px] leading-[1.6]">
          {message.tips.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      ) : null}
      {message.referToDietitian ? <DietitianReferral dietitian={dietitian} goal={goal} /> : null}
    </NutriBubble>
  );
}
