"use client";

import { useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { approveWithdrawals, reviewWithdrawal, type ActionResult } from "@/lib/admin-money/actions";
import {
  PAYOUT_TABS,
  PAYOUT_TAB_LABELS,
  ledgerCheck,
  maskedAccount,
  partnerRoleLabel,
  type PayoutAction,
  type PayoutRow,
  type PayoutStats,
  type PayoutTab,
} from "@/lib/admin-money/core";
import { adminWhen } from "@/lib/admin-records/core";
import { formatNaira } from "@/lib/format";
import { AdminHeader } from "@/components/admin-records/admin-header";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { ChipLink } from "@/components/ui/chip";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import { KpiCard } from "@/components/ui/stat";

/** Admin · Payouts. Withdrawals from partners, reviewed by finance. */
export function PayoutsView({
  tab,
  rows,
  stats,
  now,
  basePath = "/admin/payouts",
}: {
  tab: PayoutTab;
  rows: PayoutRow[];
  stats: PayoutStats;
  now: Date;
  /** Where the tab links point (the design preview passes its own). */
  basePath?: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  const approvable = rows.filter((r) => r.status === "requested" && r.ledgerOk && !r.own).map((r) => r.id);
  const chosen = selected.filter((id) => approvable.includes(id));
  const allChosen = approvable.length > 0 && chosen.length === approvable.length;

  function run(fn: () => Promise<ActionResult>) {
    setResult(null);
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) setSelected([]);
    });
  }

  const tabCount: Partial<Record<PayoutTab, number>> = { waiting: stats.waitingCount, on_hold: stats.onHoldCount, failed: stats.failedCount };

  return (
    <>
      <AdminHeader
        title="Payouts"
        description="Withdrawals from chefs, vendors, riders and dietitians · sent through Monnify"
        actions={
          tab === "waiting" ? (
            <Button
              size="md"
              disabled={!chosen.length || pending || stats.payoutsPaused}
              loading={pending && chosen.length > 0}
              onClick={() => run(() => approveWithdrawals(chosen))}
            >
              Approve selected ({chosen.length})
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Waiting for approval" value={stats.waitingCount} />
        <KpiCard label="Amount waiting" value={formatNaira(stats.waitingAmount)} note={stats.onHoldCount ? `Includes ${stats.onHoldCount} on hold` : undefined} />
        <KpiCard label="Paid this week" value={formatNaira(stats.paidThisWeek)} />
        <KpiCard label="Failed transfers" value={stats.failedCount} tone={stats.failedCount ? "danger" : "default"} />
      </div>

      {stats.payoutsPaused ? (
        <Banner tone="danger" title="Payouts are paused" className="mt-4">
          Nothing can be approved until payouts are switched back on.
        </Banner>
      ) : null}

      <nav aria-label="Payout status" className="mt-5 flex flex-wrap gap-2">
        {PAYOUT_TABS.map((t) => (
          <ChipLink key={t} href={t === "waiting" ? basePath : `${basePath}?tab=${t}`} selected={t === tab} selectedTone="dark">
            {PAYOUT_TAB_LABELS[t]}
            {tabCount[t] ? <span className="tabular-nums opacity-70">{tabCount[t]}</span> : null}
          </ChipLink>
        ))}
      </nav>

      {result ? (
        <Banner tone={result.ok ? "info" : "danger"} role={result.ok ? "status" : "alert"} className="mt-4">
          {result.ok ? (result.message ?? "Done.") : result.message}
        </Banner>
      ) : null}

      <section className="mt-4 overflow-hidden rounded-card-lg border border-border bg-card">
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">{EMPTY[tab]}</p>
        ) : (
          <DataTable label={`${PAYOUT_TAB_LABELS[tab]} withdrawals`}>
            <thead>
              <tr>
                {tab === "waiting" ? (
                  <Th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select every withdrawal that can be approved"
                      className="size-4 accent-primary"
                      checked={allChosen}
                      disabled={!approvable.length}
                      onChange={(e) => setSelected(e.target.checked ? approvable : [])}
                    />
                  </Th>
                ) : null}
                <Th>Payee</Th>
                <Th>Role</Th>
                <Th>Amount</Th>
                <Th>Bank</Th>
                <Th>{tab === "paid" ? "Paid" : tab === "failed" ? "Failed" : "Requested"}</Th>
                <Th>{tab === "failed" ? "Reason" : tab === "on_hold" ? "Note" : tab === "paid" ? "Reference" : "Ledger check"}</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <PayoutTableRow
                  key={row.id}
                  row={row}
                  tab={tab}
                  now={now}
                  checked={chosen.includes(row.id)}
                  canSelect={approvable.includes(row.id)}
                  onCheck={(on) => setSelected((s) => (on ? [...s, row.id] : s.filter((x) => x !== row.id)))}
                  busy={pending}
                  onAction={(action, note) => run(() => reviewWithdrawal(row.id, action, note))}
                  paused={stats.payoutsPaused}
                />
              ))}
            </tbody>
          </DataTable>
        )}
      </section>

      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Lock className="size-3.5" aria-hidden />
        Every approval, hold and failed transfer is recorded in the audit log with the admin&apos;s name.
      </p>
    </>
  );
}

const EMPTY: Record<PayoutTab, string> = {
  waiting: "No withdrawals are waiting. Partners' requests appear here.",
  on_hold: "Nothing is on hold.",
  paid: "No payouts yet.",
  failed: "No failed transfers.",
};

function PayoutTableRow({
  row,
  tab,
  now,
  checked,
  canSelect,
  onCheck,
  busy,
  onAction,
  paused,
}: {
  row: PayoutRow;
  tab: PayoutTab;
  now: Date;
  checked: boolean;
  canSelect: boolean;
  onCheck: (on: boolean) => void;
  busy: boolean;
  onAction: (action: PayoutAction, note?: string) => void;
  paused: boolean;
}) {
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState("");
  const check = ledgerCheck(row);
  const columns = tab === "waiting" ? 8 : 7;
  const when = tab === "paid" ? (row.paidAt ?? row.reviewedAt) : tab === "failed" ? (row.reviewedAt ?? row.requestedAt) : row.requestedAt;

  return (
    <>
      <Tr highlight={check && !check.ok && tab === "waiting" ? "attention" : checked ? "selected" : undefined}>
        {tab === "waiting" ? (
          <Td>
            <input
              type="checkbox"
              aria-label={`Select ${row.payeeName}`}
              className="size-4 accent-primary"
              checked={checked}
              disabled={!canSelect}
              onChange={(e) => onCheck(e.target.checked)}
            />
          </Td>
        ) : null}
        <Td className="font-bold">
          {row.payeeName}
          {row.isTest ? (
            <Badge tone="neutral" className="ml-2">
              Test
            </Badge>
          ) : null}
        </Td>
        <Td className="text-muted">{partnerRoleLabel(row.role)}</Td>
        <Td className="font-bold tabular-nums">{formatNaira(row.amount)}</Td>
        <Td className="text-muted">{maskedAccount(row.bankName, row.accountLast4)}</Td>
        <Td className="text-muted">{when ? adminWhen(new Date(when), now) : "—"}</Td>
        <Td className="max-w-[220px] truncate whitespace-normal">
          {tab === "waiting" && check ? (
            <Badge tone={check.ok ? "success" : "attention"}>{check.label}</Badge>
          ) : tab === "on_hold" ? (
            <span className="text-muted">{row.note ?? "—"}</span>
          ) : tab === "failed" ? (
            <span className="text-danger">{row.failureReason ?? "Transfer failed"}</span>
          ) : row.status === "processing" ? (
            <Badge tone="warning">Sending</Badge>
          ) : (
            <span className="text-muted">{row.reference ?? "—"}</span>
          )}
        </Td>
        <Td className="text-right">
          {row.own ? (
            <span className="text-xs text-muted">Your own request</span>
          ) : tab === "waiting" ? (
            <div className="flex justify-end gap-2">
              {row.ledgerOk ? (
                <Button size="sm" disabled={busy || paused} onClick={() => onAction("approve")}>
                  Approve
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" disabled={busy} aria-expanded={holding} onClick={() => setHolding((h) => !h)}>
                {row.ledgerOk ? "Hold" : "Investigate"}
              </Button>
            </div>
          ) : tab === "on_hold" ? (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => onAction("release")}>
              Release
            </Button>
          ) : tab === "failed" ? (
            <Button size="sm" variant="secondary" disabled={busy || paused || !row.ledgerOk} onClick={() => onAction("retry")}>
              Retry
            </Button>
          ) : null}
        </Td>
      </Tr>
      {holding ? (
        <tr>
          <td colSpan={columns} className="border-b border-divider bg-background px-3.5 py-3">
            {!row.ledgerOk ? (
              <p className="mb-2 text-[13px] text-attention-ink">
                The released earnings behind this request no longer add up to {formatNaira(row.amount)}. An order may have been refunded or
                another payout already covered it. Check the partner&apos;s recent orders, then hold it with a note.
              </p>
            ) : null}
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onAction("hold", note);
              }}
            >
              <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-[13px] font-bold text-ink">
                Why is it on hold?
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  required
                  placeholder="e.g. Bank name doesn't match the kitchen owner"
                  className="min-h-10 rounded-input border border-border bg-card px-3 text-sm font-medium outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </label>
              <Button type="submit" size="md" variant="dark" disabled={busy || !note.trim()}>
                Put on hold
              </Button>
              <Button size="md" variant="secondary" onClick={() => setHolding(false)}>
                Cancel
              </Button>
            </form>
          </td>
        </tr>
      ) : null}
    </>
  );
}
