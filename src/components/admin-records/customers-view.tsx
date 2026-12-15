import Link from "next/link";
import { Lock, Mail, Phone, Users } from "lucide-react";
import {
  CUSTOMER_PAGE_SIZE,
  customerQuery,
  customerStatus,
  daysAgo,
  formatPhone,
  maskPhone,
  monthYear,
  type CustomerDetail,
  type CustomerRow,
  type CustomerStats,
} from "@/lib/admin-records/core";
import { formatNaira } from "@/lib/format";
import { AdminHeader } from "@/components/admin/admin-header";
import { SuspendForm } from "./suspend-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { SearchField } from "@/components/ui/field";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import { KpiCard } from "@/components/ui/stat";

type Params = { q: string; page: number; id: string | null };

/** Admin · Customers. Accounts, orders and complaints; never health goals or dietitian notes. */
export function CustomersView({
  customers,
  total,
  stats,
  params,
  detail,
  canSuspend,
  now,
  basePath = "/admin/customers",
}: {
  customers: CustomerRow[];
  total: number;
  stats: CustomerStats;
  params: Params;
  detail: CustomerDetail | null;
  canSuspend: boolean;
  now: Date;
  basePath?: string;
}) {
  const to = (params.page - 1) * CUSTOMER_PAGE_SIZE + customers.length;

  return (
    <>
      <AdminHeader
        title="Customers"
        subtitle="Accounts, orders and support history"
        actions={
          <form role="search" action={basePath} className="w-full sm:w-[310px]">
            <SearchField label="Search customers" name="q" defaultValue={params.q} placeholder="Search name, phone or email" />
          </form>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Total customers" value={stats.total.toLocaleString("en-NG")} />
        <KpiCard label="New this week" value={stats.newThisWeek.toLocaleString("en-NG")} />
        <KpiCard
          label="Ordered again within 30 days"
          value={stats.repeatPercent === null ? "—" : `${stats.repeatPercent}%`}
          note={stats.repeatPercent === null ? "Shows once first orders are a month old" : undefined}
        />
        <KpiCard label="Open complaints" value={stats.openComplaints} />
      </div>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="overflow-hidden rounded-card-lg border border-border bg-card">
          {customers.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <Users className="size-6 text-muted" aria-hidden />
              <p className="mt-3 text-sm font-bold text-ink">{params.q ? `No customers match “${params.q}”` : "No customers yet"}</p>
              {params.q ? (
                <Link href={basePath} className={buttonClasses({ variant: "secondary", size: "md", className: "mt-4" })}>
                  Clear search
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              <DataTable label="Customers">
                <thead>
                  <tr>
                    <Th>Customer</Th>
                    <Th>Phone</Th>
                    <Th>Area</Th>
                    <Th>Orders</Th>
                    <Th>Last order</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => {
                    const status = customerStatus(c);
                    const selected = detail?.id === c.id;
                    return (
                      <Tr key={c.id} highlight={selected ? "selected" : undefined}>
                        <Td className="font-bold">
                          <Link
                            href={`${basePath}${customerQuery(params, { id: c.id })}`}
                            aria-current={selected ? "true" : undefined}
                            className="rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                            scroll={false}
                          >
                            {c.name}
                          </Link>
                        </Td>
                        <Td className="text-muted tabular-nums">{maskPhone(c.phone)}</Td>
                        <Td>{c.area ?? "—"}</Td>
                        <Td className="tabular-nums">{c.orders}</Td>
                        <Td className="text-muted">{c.lastOrderAt ? daysAgo(new Date(c.lastOrderAt), now) : "No orders"}</Td>
                        <Td>
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </DataTable>
              {total > CUSTOMER_PAGE_SIZE ? (
                <div className="flex items-center justify-between gap-3 border-t border-divider px-4 py-3">
                  <p className="text-[13px] text-muted">
                    Showing {(params.page - 1) * CUSTOMER_PAGE_SIZE + 1}–{to} of {total.toLocaleString("en-NG")}
                  </p>
                  <div className="flex gap-2">
                    {params.page > 1 ? (
                      <Link href={`${basePath}${customerQuery(params, { page: params.page - 1, id: null })}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                        Previous
                      </Link>
                    ) : null}
                    {to < total ? (
                      <Link href={`${basePath}${customerQuery(params, { page: params.page + 1, id: null })}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
                        Next
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>

        {detail ? (
          <CustomerPanel customer={detail} canSuspend={canSuspend} now={now} />
        ) : customers.length ? (
          <aside className="hidden rounded-card-lg border border-dashed border-border px-6 py-10 text-center text-sm text-muted xl:block">
            Choose a customer to see their complaints and recent orders.
          </aside>
        ) : null}
      </div>
    </>
  );
}

function CustomerPanel({ customer: c, canSuspend, now }: { customer: CustomerDetail; canSuspend: boolean; now: Date }) {
  const complaint = c.complaints[0] ?? null;
  const refundOrder = complaint?.orderId ?? c.recentOrders[0]?.orderId ?? null;

  return (
    <aside aria-label={`${c.name}, customer details`} className="rounded-card-lg border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <Avatar name={c.name} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate text-lg font-extrabold text-ink">{c.name}</h2>
          <p className="text-[13px] text-muted">
            Customer since {monthYear(new Date(c.joinedAt))}
            {c.area ? ` · ${c.area}` : ""}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid gap-1.5 text-[13px]">
        <div className="flex items-center gap-2">
          <dt>
            <Phone className="size-3.5 text-muted" aria-label="Phone" />
          </dt>
          <dd className="tabular-nums">{c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{formatPhone(c.phone)}</a> : "No phone yet"}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt>
            <Mail className="size-3.5 text-muted" aria-label="Email" />
          </dt>
          <dd className="truncate">{c.email ?? "—"}</dd>
        </div>
      </dl>

      {c.suspendedAt ? (
        <div className="mt-4 rounded-card bg-danger-soft px-4 py-3 text-[13px] text-danger-ink">
          <p className="font-bold">Suspended {daysAgo(new Date(c.suspendedAt), now).toLowerCase()}</p>
          {c.suspendedReason ? <p className="mt-0.5">{c.suspendedReason}</p> : null}
        </div>
      ) : null}

      {c.complaints.map((k) => (
        <div key={k.orderId} className="mt-4 rounded-card bg-orange-soft px-4 py-3 text-[13px] text-attention-ink">
          <p className="font-bold">
            Complaint on #{k.orderNumber}
            {k.state === "under_review" ? " · under review" : ""}
          </p>
          {k.note ? <p className="mt-0.5">“{k.note}”</p> : null}
          <p className="mt-0.5">
            {k.provider ? `${k.provider} · ` : ""}
            Updated {daysAgo(new Date(k.at), now).toLowerCase()}
          </p>
        </div>
      ))}

      <h3 className="mt-5 text-sm font-bold text-ink">Recent orders</h3>
      {c.recentOrders.length ? (
        <ul className="mt-2 grid gap-1.5 text-[13px]">
          {c.recentOrders.map((o) => (
            <li key={o.orderId} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">
                #{o.orderNumber}
                {o.provider ? ` · ${o.provider}` : ""}
                {o.isTest ? <span className="text-muted"> · test</span> : null}
                {o.refundStatus === "pending" ? <span className="text-attention-ink"> · refund pending</span> : null}
              </span>
              <span className="font-bold tabular-nums">{formatNaira(o.total)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[13px] text-muted">No orders yet.</p>
      )}

      <p className="mt-4 flex gap-2 text-xs text-muted">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Health goals and dietitian notes are private to the customer and their dietitian, so they don&apos;t appear here.
      </p>

      <div className="mt-4 flex flex-wrap gap-2 [&>a]:flex-1">
        {refundOrder ? (
          <Link href={`/admin/orders?order=${refundOrder}`} className={buttonClasses({ size: "md" })}>
            {complaint ? "Refund order" : "Open latest order"}
          </Link>
        ) : null}
        {c.email ? (
          <a href={`mailto:${c.email}`} className={buttonClasses({ variant: "secondary", size: "md" })}>
            Message
          </a>
        ) : null}
        {canSuspend && !c.isAdmin ? <SuspendForm key={c.id} customerId={c.id} name={c.name} suspended={Boolean(c.suspendedAt)} /> : null}
      </div>
    </aside>
  );
}
