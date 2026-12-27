import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Sparkles, X } from "lucide-react";
import { CONDITION_NOTE, DISCLAIMER, URGENT_NOTE } from "@/lib/nutri/core";
import type { DietitianSummary } from "@/lib/consultations/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Avatar } from "@/components/ui/avatar";
import { Banner } from "@/components/ui/banner";
import { buttonClasses, iconButtonClasses } from "@/components/ui/button";

/** Nutri's round mark: bright green sparkles on near-black (canvas: every Nutri header). */
export function NutriMark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-full bg-ink text-bright-green", size === "md" ? "size-10" : "size-8")}>
      <Sparkles className={size === "md" ? "size-5" : "size-4"} strokeWidth={2.2} />
    </span>
  );
}

/** White header of every Nutri screen: close (welcome) or back, the mark, "Nutri" and what this screen does. */
export function NutriHeader({ subtitle, backHref, close = false }: { subtitle: string; backHref: string; close?: boolean }) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-border bg-card px-4 py-3.5">
      <Link href={backHref} aria-label={close ? "Close Nutri" : "Back"} title={close ? "Close Nutri" : "Back"} className={iconButtonClasses({ tone: "outline", size: "md", className: "size-10" })}>
        {close ? <X className="size-5" aria-hidden /> : <ChevronLeft className="size-5" aria-hidden />}
      </Link>
      <NutriMark />
      <div className="min-w-0 flex-1">
        <h1 className="text-base font-extrabold text-ink">Nutri</h1>
        <p className="truncate text-xs text-muted">{subtitle}</p>
      </div>
    </header>
  );
}

/** Nutri's speech bubble (white, left), wider than a chat bubble so cards fit inside. */
export function NutriBubble({ children, className, wide = false }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn("self-start rounded-[18px_18px_18px_6px] border border-border bg-card px-3.5 py-3 text-sm leading-[1.5] text-ink", wide ? "w-[90%]" : "max-w-[88%]", className)}>
      {children}
    </div>
  );
}

/** The person's own bubble (green, right). */
export function MyBubble({ children }: { children: ReactNode }) {
  return <div className="max-w-[80%] self-end rounded-[16px_16px_6px_16px] bg-primary px-3 py-2.5 text-sm leading-[1.45] break-words whitespace-pre-line text-white">{children}</div>;
}

/** "Because this is a health condition…" note plus a dietitian to book (canvas: Ask Nutri). */
export function DietitianReferral({ dietitian, goal }: { dietitian: DietitianSummary | null; goal?: string | null }) {
  const listHref = goal ? `/dietitians?goal=${encodeURIComponent(goal)}` : "/dietitians";
  return (
    <div className="flex flex-col gap-2.5">
      <p className="rounded-input bg-orange-soft px-3 py-2.5 text-[13px] leading-[1.45] text-attention-ink">{CONDITION_NOTE}</p>
      {dietitian ? (
        <Link href={`/dietitians/${dietitian.id}`} className="flex items-center gap-2.5 rounded-[14px] border border-border p-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary">
          <Avatar name={dietitian.name} tone="mint" size="lg" shape="rounded" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="truncate text-[13px]">{dietitian.title}</b>
            <span className="truncate text-xs text-muted">
              {dietitian.specialtyLine}
              {dietitian.fee !== null ? ` · ${formatNaira(dietitian.fee)}` : ""}
            </span>
          </span>
        </Link>
      ) : null}
      <Link href={dietitian ? `/dietitians/${dietitian.id}` : listHref} className={buttonClasses({ variant: "primary", size: "md", block: true })}>
        Book a dietitian chat
      </Link>
    </div>
  );
}

export function UrgentNote() {
  return (
    <Banner tone="danger" title="Get help now">
      {URGENT_NOTE}
    </Banner>
  );
}

export function Disclaimer() {
  return <p className="text-center text-[11px] leading-snug text-muted">{DISCLAIMER}</p>;
}

/** Small grey line under the composer: "3 Nutri messages left today". */
export function TurnsLine({ text }: { text: string | null }) {
  return text ? <p className="text-center text-[11px] font-semibold text-muted">{text}</p> : null;
}
