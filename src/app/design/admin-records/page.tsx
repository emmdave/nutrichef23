import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { PayoutRow, PayoutStats, Settings } from "@/lib/admin-money/core";
import type { TeamMember } from "@/lib/admin-money/server";
import { parseAuditFilters, type AuditEntry, type CustomerDetail, type CustomerRow } from "@/lib/admin-records/core";
import { AdminTeam } from "@/components/admin-money/admin-team";
import { PayoutsView } from "@/components/admin-money/payouts-view";
import { SettingsForm } from "@/components/admin-money/settings-form";
import { AuditView } from "@/components/admin-records/audit-view";
import { CustomersView } from "@/components/admin-records/customers-view";

export const metadata: Metadata = { title: "Admin payouts, audit, customers, settings preview" };

// Development-only preview of the four admin screens with canvas sample data. 404 in production.

const NOW = new Date("2026-12-15T15:40:00Z"); // 4:40 PM in Lagos
const at = (lagos: string) => new Date(`${lagos}+01:00`).toISOString();
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const payouts: PayoutRow[] = [
  { id: uuid(1), payeeName: "Amara's Kitchen", role: "chef", amount: 48600, bankName: "GTBank", accountLast4: "4821", status: "requested", requestedAt: at("2026-12-15T15:10:00"), reviewedAt: null, reviewerName: null, note: null, failureReason: null, paidAt: null, reference: null, isTest: false, ledgerOk: true, own: false },
  { id: uuid(2), payeeName: "Tunde Bakare", role: "rider", amount: 12400, bankName: "Opay", accountLast4: "0937", status: "requested", requestedAt: at("2026-12-15T13:45:00"), reviewedAt: null, reviewerName: null, note: null, failureReason: null, paidAt: null, reference: null, isTest: false, ledgerOk: true, own: false },
  { id: uuid(3), payeeName: "Green Cup Blends", role: "fruit_and_blend", amount: 31200, bankName: "Access", accountLast4: "1150", status: "requested", requestedAt: at("2026-12-14T11:00:00"), reviewedAt: null, reviewerName: null, note: null, failureReason: null, paidAt: null, reference: null, isTest: false, ledgerOk: false, own: false },
  { id: uuid(4), payeeName: "Dr. Ife Okafor, RD", role: "dietitian", amount: 22500, bankName: "Zenith", accountLast4: "7764", status: "requested", requestedAt: at("2026-12-14T09:20:00"), reviewedAt: null, reviewerName: null, note: null, failureReason: null, paidAt: null, reference: null, isTest: false, ledgerOk: true, own: false },
];
const payoutStats: PayoutStats = { waitingCount: 4, waitingAmount: 114700, onHoldCount: 0, paidThisWeek: 286300, failedCount: 1, payoutsPaused: false };

const audit: AuditEntry[] = [
  { id: 6, at: at("2026-12-15T15:22:00"), actorName: "David Oluwatobi", actorEmail: "david@example.com", isSystem: false, action: "document.viewed", targetType: "verification_document", targetId: "x", details: { applicant: "Kemi Adeyemi", label: "Health certificate" } },
  { id: 5, at: at("2026-12-15T14:14:00"), actorName: "David Oluwatobi", actorEmail: "david@example.com", isSystem: false, action: "application.approved", targetType: "role_application", targetId: "y", details: { name: "Amara's Kitchen", label: "Chef", note: "All 3 checklist items ticked" } },
  { id: 4, at: at("2026-12-15T13:52:00"), actorName: null, actorEmail: null, isSystem: true, action: "withdrawal.paid", targetType: "withdrawal", targetId: "z", details: { payee: "Tunde Bakare", role: "rider", amount: 9800, reference: "MNFY-73821" } },
  { id: 3, at: at("2026-12-15T11:05:00"), actorName: null, actorEmail: null, isSystem: true, action: "earnings.released", targetType: "order", targetId: "o", details: { payee: "Amara's Kitchen", role: "chef", net: 6300, note: "Order NC-1031" } },
  { id: 2, at: at("2026-12-14T18:40:00"), actorName: "Bisi Ade", actorEmail: "bisi@example.com", isSystem: false, action: "withdrawal.held", targetType: "withdrawal", targetId: "w", details: { payee: "Green Cup Blends", role: "fruit_and_blend", amount: 31200, note: "Bank name doesn't match" } },
  { id: 1, at: at("2026-12-14T09:12:00"), actorName: "David Oluwatobi", actorEmail: "david@example.com", isSystem: false, action: "settings.changed", targetType: "settings", targetId: "fees_and_settings", details: { changes: { rider_offer_secs: [30, 25] } } },
];

const customers: CustomerRow[] = [
  { id: uuid(11), name: "Ngozi Eze", phone: "+2348031235678", email: "ngozi@example.com", area: "Ikate", orders: 14, lastOrderAt: at("2026-12-15T12:00:00"), openComplaints: 1, suspended: false },
  { id: uuid(12), name: "Femi Adeyemi", phone: "+2348101112210", email: "femi@example.com", area: "Lekki Ph 1", orders: 6, lastOrderAt: at("2026-12-15T09:00:00"), openComplaints: 0, suspended: false },
  { id: uuid(13), name: "Halima Bello", phone: "+2347034449031", email: "halima@example.com", area: "Yaba", orders: 3, lastOrderAt: at("2026-12-12T19:00:00"), openComplaints: 0, suspended: false },
  { id: uuid(14), name: "Chuka Obi", phone: "+2349055554417", email: "chuka@example.com", area: "Surulere", orders: 9, lastOrderAt: at("2026-12-01T13:00:00"), openComplaints: 0, suspended: true },
];
const detail: CustomerDetail = {
  id: uuid(11),
  name: "Ngozi Eze",
  phone: "+2348031235678",
  email: "ngozi@example.com",
  area: "Ikate",
  joinedAt: at("2026-03-02T10:00:00"),
  suspendedAt: null,
  suspendedReason: null,
  isAdmin: false,
  complaints: [{ orderId: uuid(21), orderNumber: "NC-1044", provider: "Green Cup Blends", state: "open", note: "Smoothie arrived warm and half spilled.", at: at("2026-12-15T14:40:00") }],
  recentOrders: [
    { orderId: uuid(21), orderNumber: "NC-1044", provider: "Green Cup Blends", total: 6800, status: "delivered", refundStatus: "none", isTest: false, createdAt: at("2026-12-15T12:00:00") },
    { orderId: uuid(22), orderNumber: "NC-1030", provider: "Amara's Kitchen", total: 13300, status: "delivered", refundStatus: "none", isTest: false, createdAt: at("2026-12-11T13:00:00") },
  ],
};

const settings: Settings = {
  chefRate: 10,
  fruitAndBlendRate: 10,
  dietitianRate: 10,
  riderShare: 80,
  unconfirmed: ["chef", "dietitian", "fruit_and_blend", "rider"],
  serviceFee: 500,
  serviceFeeIsPercent: false,
  deliveryBaseFee: 1000,
  riderOfferSecs: 25,
  alertAfterOffers: 4,
  reminderDays: 14,
  hideOnExpiry: true,
};
const team: TeamMember[] = [
  { userId: uuid(31), name: "David Oluwatobi", email: "david@example.com", role: "super_admin", isMe: true },
  { userId: uuid(32), name: "Bisi Ade", email: "bisi@example.com", role: "finance", isMe: false },
  { userId: uuid(33), name: "Kola Ige", email: "kola@example.com", role: "operations", isMe: false },
];

const SCREENS = ["payouts", "payouts-empty", "audit", "audit-empty", "customers", "customers-empty", "settings"] as const;

export default function AdminRecordsPreview({ searchParams }: PageProps<"/design/admin-records">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/admin-records">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "payouts";
  const base = `/design/admin-records?screen=${which}`;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-6 lg:px-8">
      <nav className="mb-4 flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/admin-records?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which.startsWith("payouts") ? (
        <PayoutsView tab="waiting" rows={which === "payouts" ? payouts : []} stats={which === "payouts" ? payoutStats : { ...payoutStats, waitingCount: 0, waitingAmount: 0, paidThisWeek: 0, failedCount: 0 }} now={NOW} basePath={base} />
      ) : which.startsWith("audit") ? (
        <AuditView entries={which === "audit" ? audit : []} total={which === "audit" ? 248 : 0} filters={parseAuditFilters({})} now={NOW} basePath={base} />
      ) : which.startsWith("customers") ? (
        <CustomersView
          customers={which === "customers" ? customers : []}
          total={which === "customers" ? 4 : 0}
          stats={which === "customers" ? { total: 1284, newThisWeek: 37, repeatPercent: 46, openComplaints: 3 } : { total: 0, newThisWeek: 0, repeatPercent: null, openComplaints: 0 }}
          params={{ q: "", page: 1, id: which === "customers" ? detail.id : null }}
          detail={which === "customers" ? detail : null}
          canSuspend
          now={NOW}
          basePath={base}
        />
      ) : (
        <>
          <SettingsForm settings={settings} />
          <AdminTeam team={team} />
        </>
      )}
    </div>
  );
}
