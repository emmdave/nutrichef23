import { ArrowDown, ArrowUp, Wallet } from "lucide-react";
import { earningsSummary, formatRate, maskedAccount, shortWhen, weekBars } from "@/lib/chef/core";
import type { Earnings } from "@/lib/chef/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { TransactionRow } from "@/components/ui/list";

/** Chef · Earnings: balance card, this week's chart and money in and out. */
// Words that differ between kitchens (orders, released after delivery) and dietitians (consultations).
const WORDS = {
  order: { item: "Order", released: "Released after delivery", tests: "Test orders", sales: "sales", extraFees: "delivery and service fees", empty: "Each delivered order" },
  consultation: { item: "Consultation", released: "Released after each session", tests: "Test bookings", sales: "consultation fees", extraFees: "service fees", empty: "Each completed consultation" },
} as const;

export function EarningsView({ earnings, now, source = "order" }: { earnings: Earnings; now: Date; source?: "order" | "consultation" }) {
  const w = WORDS[source];
  const { entries, withdrawals, pendingSubtotals, rate, payoutAccount } = earnings;
  const summary = earningsSummary(entries, withdrawals, pendingSubtotals, rate);
  // Before launch every order is a test order: chart them so the screen shows the week's work.
  const onlyTest = entries.length > 0 && entries.every((e) => e.isTest);
  const bars = weekBars(entries, now, { includeTest: onlyTest });
  const weekTotal = bars.reduce((s, b) => s + b.amount, 0);
  const max = Math.max(...bars.map((b) => b.amount), 1);
  const account = payoutAccount ? maskedAccount(payoutAccount.accountNumber, null) : null;

  const rows = [
    ...entries.slice(0, 20).map((e) => ({
      key: `e-${e.id}`,
      at: e.createdAt,
      title: e.orderNumber ? (source === "order" ? `Order #${e.orderNumber}` : `${w.item} ${e.orderNumber}`) : w.item,
      subtitle: `${shortWhen(new Date(e.createdAt), now)} · after ${formatRate(e.feeRate ?? rate)} fee${e.isTest ? " · Test, not paid out" : ""}${e.status === "reversed" ? " · Reversed" : ""}`,
      amount: formatNaira(e.net, { sign: true }),
      direction: "in" as const,
    })),
    ...withdrawals.map((w) => ({
      key: `w-${w.id}`,
      at: w.createdAt,
      title: "Withdrawal to bank",
      subtitle: `${shortWhen(new Date(w.createdAt), now)} · ${w.status === "completed" ? "Paid" : w.status === "failed" ? "Failed" : "Processing"}`,
      amount: formatNaira(-w.amount),
      direction: "out" as const,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20);

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Earnings</h1>

      <section aria-label="Balance" className="flex flex-col gap-3 rounded-hero bg-[#0f231a] p-5 text-white">
        <div>
          <p className="text-[13px] text-white/70">Available to withdraw</p>
          <p className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums">{formatNaira(summary.available)}</p>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs text-white/70">
          <span>Pending: {formatNaira(summary.pending)}</span>
          <span>{w.released}</span>
        </div>
        {summary.test > 0 ? <p className="text-xs text-white/70">{w.tests}: {formatNaira(summary.test)} (practice only, never paid out)</p> : null}
        <div className="grid grid-cols-[1.3fr_1fr] gap-2.5">
          <button
            type="button"
            disabled
            aria-describedby="withdraw-note"
            className="min-h-12 rounded-button bg-bright-green px-4 text-sm font-bold text-[#0b2a1c] opacity-60"
          >
            Withdraw
          </button>
          <span className="flex min-h-12 items-center justify-center rounded-button border border-white/20 px-3 text-[13px] font-bold">
            {account ?? "No bank yet"}
          </span>
        </div>
        <p id="withdraw-note" className="text-xs text-white/70">
          Withdrawals open when card payments go live. NutriChef keeps {formatRate(rate)} of your {w.sales}; {w.extraFees} aren&apos;t part of your earnings.
        </p>
      </section>

      <Card padding="lg" as="section" aria-labelledby="week-heading">
        <div className="flex items-baseline justify-between">
          <h2 id="week-heading" className="text-[15px] font-extrabold text-ink">
            This week{onlyTest ? ` (${w.tests.toLowerCase()})` : ""}
          </h2>
          <p className="text-sm font-extrabold tabular-nums text-ink">{formatNaira(weekTotal)}</p>
        </div>
        <ol className="mt-4 grid h-28 grid-cols-7 items-end gap-2" aria-label="Earnings per day">
          {bars.map((b) => (
            <li key={b.day} className="flex h-full flex-col items-center justify-end gap-1.5">
              <span
                className={cn("w-full rounded-[8px]", b.isToday ? "bg-primary" : "bg-chart")}
                style={{ height: `${Math.max(6, (b.amount / max) * 100)}%` }}
                aria-hidden
              />
              <span className={cn("text-[11px]", b.isToday ? "font-bold text-ink" : "text-muted")}>{b.day}</span>
              <span className="sr-only">{formatNaira(b.amount)}</span>
            </li>
          ))}
        </ol>
      </Card>

      {rows.length ? (
        <Card padding="lg" as="section" aria-label="Money in and out">
          <ul>
            {rows.map((r) => (
              <TransactionRow
                key={r.key}
                title={r.title}
                subtitle={r.subtitle}
                amount={r.amount}
                direction={r.direction}
                icon={r.direction === "in" ? <ArrowUp /> : <ArrowDown />}
              />
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState Icon={Wallet} title="No earnings yet">
          {w.empty} adds your share here, after the {formatRate(rate)} NutriChef fee.
        </EmptyState>
      )}
    </main>
  );
}
