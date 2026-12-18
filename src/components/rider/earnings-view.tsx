import Link from "next/link";
import { ArrowDown, Bike, CircleCheck, Wallet } from "lucide-react";
import { clockTime, earningsSummary, formatRate, maskedAccount, shortWhen } from "@/lib/chef/core";
import { formatKm, sharePercent } from "@/lib/rider/core";
import type { RiderEarnings } from "@/lib/rider/server";
import { formatNaira } from "@/lib/format";
import { EmptyState } from "@/components/ui/empty-state";
import { TransactionRow } from "@/components/ui/list";
import { InlineStat } from "@/components/ui/stat";

/** Rider · Earnings: "Delivered!" banner after a trip, balance card with this week, money in and out. */
export function RiderEarningsView({ earnings, now, delivered }: { earnings: RiderEarnings; now: Date; delivered: string | null }) {
  const { entries, withdrawals, week, platformPercent, payoutAccount } = earnings;
  // Same balance rules as the kitchen: released real earnings less withdrawals in progress; test
  // deliveries are shown but never withdrawable.
  const { available, test } = earningsSummary(entries, withdrawals, [], platformPercent);
  const justDelivered = delivered ? entries.find((e) => e.orderNumber === delivered) : null;
  const account = payoutAccount ? maskedAccount(payoutAccount) : null;

  const rows = [
    ...entries.slice(0, 30).map((e) => ({
      key: `e-${e.id}`,
      at: e.createdAt,
      title: `#${e.orderNumber ?? "Delivery"}${e.area ? ` · ${e.area}` : ""}`,
      subtitle: `${shortWhen(new Date(e.createdAt), now)}, ${clockTime(new Date(e.createdAt))}${e.distanceKm != null ? ` · ${formatKm(e.distanceKm)}` : ""}${e.isTest ? " · Test, not paid out" : ""}${e.status === "reversed" ? " · Reversed" : ""}`,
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
    .slice(0, 30);

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-5 pb-8">
      {delivered ? (
        <section role="status" className="flex items-center gap-3 rounded-card-lg bg-mint px-4 py-3">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white">
            <CircleCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold text-ink">Delivered! #{delivered}</p>
            <p className="truncate text-xs text-muted">
              {justDelivered ? `${formatNaira(justDelivered.net)} added to your balance` : "Your pay is added to your balance"}
            </p>
          </div>
          <Link href="/rider" className="shrink-0 rounded-input px-2 py-2 text-sm font-bold text-primary outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-primary">
            Next job
          </Link>
        </section>
      ) : null}

      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Earnings</h1>

      <section aria-label="Balance" className="flex flex-col gap-4 rounded-hero bg-[#0f231a] p-5 text-white">
        <div>
          <p className="text-[13px] text-white/70">Available to withdraw</p>
          <p className="mt-1 text-[34px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums">{formatNaira(Math.max(0, available))}</p>
        </div>
        <div className="flex gap-3 border-t border-white/10 pt-3">
          <InlineStat value={week.trips} label="Trips this week" />
          <InlineStat value={formatKm(week.km)} label="Distance" />
          <InlineStat value={formatNaira(week.earned)} label="This week" />
        </div>
        {test > 0 ? <p className="text-xs text-white/70">Test deliveries: {formatNaira(test)} (practice only, never paid out)</p> : null}
        <button
          type="button"
          disabled
          aria-describedby="withdraw-note"
          className="min-h-12 rounded-button bg-bright-green px-4 text-sm font-bold text-[#0b2a1c] opacity-60"
        >
          Withdraw to bank{account ? ` · ${account}` : ""}
        </button>
        <p id="withdraw-note" className="text-xs text-white/70">
          Withdrawals open when card payments go live. You keep {sharePercent(platformPercent)} of each delivery fee (NutriChef keeps {formatRate(platformPercent)}).
        </p>
      </section>

      {rows.length ? (
        <section aria-label="Deliveries and withdrawals" className="rounded-card-lg border border-border bg-card px-4 py-1">
          <ul>
            {rows.map((r) => (
              <TransactionRow
                key={r.key}
                title={r.title}
                subtitle={r.subtitle}
                amount={r.amount}
                direction={r.direction}
                icon={r.direction === "in" ? <Bike /> : <ArrowDown />}
              />
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState Icon={Wallet} title="No earnings yet">
          Each delivery adds your pay here once the customer&apos;s code is accepted.
        </EmptyState>
      )}
    </main>
  );
}
