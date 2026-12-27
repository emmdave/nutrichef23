import Link from "next/link";
import { Download } from "lucide-react";
import { activityLine, clockLabel, ISSUE_LABEL, ROLE_PLURAL, waitingLabel, type AttentionRow, type OverviewStats, type Period } from "@/lib/admin/core";
import type { ActivityItem } from "@/lib/admin/server";
import { formatNaira } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/stat";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import { AdminHeader } from "./admin-header";
import { PeriodSelect } from "./period-select";

export type OverviewData = {
  greeting: string;
  firstName: string;
  dayLabel: string;
  period: Period;
  stats: OverviewStats;
  /** null when this admin's role can't see orders. */
  attention: AttentionRow[] | null;
  activity: ActivityItem[];
  can: { orders: boolean; verification: boolean; payouts: boolean; export: boolean };
  now: Date;
};

const ORDERS_LABEL: Record<Period, string> = { today: "Orders today", "7d": "Orders, last 7 days", "30d": "Orders, last 30 days" };
const SALES_LABEL: Record<Period, string> = { today: "Gross sales", "7d": "Gross sales, 7 days", "30d": "Gross sales, 30 days" };
const QUEUE_ORDER = ["chef", "dietitian", "fruit_and_blend", "rider"] as const;

/** Admin · Overview: today's numbers, what needs a person now, the review queue, payouts and recent actions. */
export function OverviewView({ greeting, firstName, dayLabel, period, stats, attention, activity, can, now }: OverviewData) {
  return (
    <main>
      <AdminHeader
        title={`${greeting}${firstName ? `, ${firstName}` : ""}`}
        subtitle={`${dayLabel} · Lagos`}
        actions={
          <>
            <PeriodSelect value={period} />
            {can.export ? (
              // A file download, so a plain link rather than client-side navigation.
              <a href={`/admin/export?period=${period}`} download className={buttonClasses({ size: "md" })}>
                <Download className="size-4" aria-hidden />
                Export report
              </a>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label={ORDERS_LABEL[period]}
          value={stats.orders.toLocaleString("en-NG")}
          note={stats.testOrders ? `Plus ${stats.testOrders} test ${stats.testOrders === 1 ? "order" : "orders"}` : undefined}
        />
        <KpiCard label={SALES_LABEL[period]} value={formatNaira(stats.grossSales)} note="Paid orders, before refunds" />
        <KpiCard label="Active chefs & vendors" value={stats.activeKitchens.toLocaleString("en-NG")} note="Open for orders now" />
        <KpiCard label="Riders online" value={stats.ridersOnline.toLocaleString("en-NG")} />
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {attention ? <AttentionCard rows={attention} now={now} /> : null}
        <QueueCard stats={stats} canOpen={can.verification} now={now} />
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card as="section" padding="lg" aria-labelledby="payouts-title">
          <h2 id="payouts-title" className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">
            Payouts waiting
          </h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-muted">
              {stats.payoutsWaiting} withdrawal {stats.payoutsWaiting === 1 ? "request" : "requests"} · {formatNaira(stats.payoutsWaitingTotal)} total
            </p>
            {can.payouts ? (
              <ButtonLink href="/admin/payouts" size="md">
                Review payouts
              </ButtonLink>
            ) : null}
          </div>
        </Card>

        <Card as="section" padding="lg" aria-labelledby="activity-title">
          <h2 id="activity-title" className="text-[17px] font-extrabold tracking-[-0.01em] text-ink">
            Recent admin activity
          </h2>
          {activity.length ? (
            <ul className="mt-3 flex flex-col gap-1.5">
              {activity.map((a) => (
                <li key={a.id} className="text-[13px] text-muted">
                  <span className="font-bold text-ink">{a.actor}</span> {activityLine(a.action, a.details)} · {clockLabel(a.at, now)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[13px] text-muted">No admin actions yet.</p>
          )}
        </Card>
      </div>
    </main>
  );
}

function AttentionCard({ rows, now }: { rows: AttentionRow[]; now: Date }) {
  const shown = rows.slice(0, 5);
  return (
    <Card as="section" padding="lg" aria-labelledby="attention-title">
      <SectionHeader title={<span id="attention-title">Needs attention</span>} action={{ label: "All orders", href: "/admin/orders?tab=attention" }} />
      {shown.length ? (
        <DataTable label="Orders that need attention" className="mt-2">
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Issue</Th>
              <Th>Waiting</Th>
              <Th>Kitchen</Th>
              <Th>
                <span className="sr-only">Action</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const issue = ISSUE_LABEL[r.issue];
              return (
                <Tr key={`${r.orderId}-${r.issue}-${r.problemId ?? ""}`}>
                  <Td className="font-bold">#{r.orderNumber}</Td>
                  <Td>
                    <Badge tone={issue.tone}>{issue.label}</Badge>
                  </Td>
                  <Td className="tabular-nums">{waitingLabel(r.since, now)}</Td>
                  <Td>{r.kitchen ?? "Kitchen"}</Td>
                  <Td>
                    <Link
                      href={`/admin/orders?tab=attention&order=${r.orderId}`}
                      className="rounded-sm text-[13px] font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {issue.action}
                      <span className="sr-only"> for order {r.orderNumber}</span>
                    </Link>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </DataTable>
      ) : (
        <p className="mt-3 text-[13px] text-muted">Nothing needs a person right now. Late kitchens, orders without a rider and rider problems show here.</p>
      )}
    </Card>
  );
}

function QueueCard({ stats, canOpen, now }: { stats: OverviewStats; canOpen: boolean; now: Date }) {
  return (
    <Card as="section" padding="lg" aria-labelledby="queue-title">
      <SectionHeader title={<span id="queue-title">Verification queue</span>} action={canOpen ? { label: "Open", href: "/admin/verification" } : undefined} />
      <ul className="mt-3 grid grid-cols-2 gap-2.5">
        {QUEUE_ORDER.map((role) => (
          <li key={role} className="rounded-card bg-background px-3 py-2.5">
            <p className="text-xl font-extrabold tabular-nums text-ink">{stats.queue[role]}</p>
            <p className="text-xs text-muted">{ROLE_PLURAL[role]}</p>
          </li>
        ))}
      </ul>
      {stats.renewals || stats.oldestApplication ? (
        <p className="mt-2.5 text-xs text-muted">
          {stats.renewals ? `${stats.renewals} renewed ${stats.renewals === 1 ? "document" : "documents"} to check` : null}
          {stats.renewals && stats.oldestApplication ? " · " : null}
          {stats.oldestApplication ? `Oldest application waiting ${waitingLabel(stats.oldestApplication, now)}` : null}
        </p>
      ) : null}
      {stats.expiringDocuments ? (
        <Banner tone="attention" className="mt-3" title={`${stats.expiringDocuments} ${stats.expiringDocuments === 1 ? "document expires" : "documents expire"} within 14 days.`}>
          Owners see a renewal reminder on their documents page.
        </Banner>
      ) : null}
    </Card>
  );
}
