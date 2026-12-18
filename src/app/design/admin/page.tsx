import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Leaf } from "lucide-react";
import type { AttentionRow, OverviewStats, RiderOption } from "@/lib/admin/core";
import type { ActivityItem, AdminOrderRow, DispatchDetail, QueueItem, ReviewApplication, ReviewRenewal } from "@/lib/admin/server";
import { OrdersView } from "@/components/admin/orders-view";
import { OverviewView } from "@/components/admin/overview-view";
import { VerificationView } from "@/components/admin/verification-view";
import { AdminNav } from "@/components/nav/admin-nav";
import { ADMIN_SECTION_KEYS } from "@/components/nav/nav-config";

export const metadata: Metadata = { title: "Admin screens preview" };

// Development-only preview of the admin Overview, Orders & dispatch and Verification screens with
// canvas sample data (Tue 15 Dec 2026, 2:10 PM in Lagos). Buttons call the real actions, which
// refuse without an admin session. 404 in production.

const NOW = new Date("2026-12-15T13:10:00Z");
const ago = (mins: number) => new Date(NOW.getTime() - mins * 60000).toISOString();
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const stats: OverviewStats = {
  orders: 48,
  testOrders: 3,
  grossSales: 512400,
  activeKitchens: 17,
  ridersOnline: 9,
  queue: { chef: 3, dietitian: 2, fruit_and_blend: 1, rider: 1 },
  renewals: 2,
  oldestApplication: ago(2 * 24 * 60 + 30),
  expiringDocuments: 4,
  payoutsWaiting: 6,
  payoutsWaitingTotal: 284500,
};

const attention: AttentionRow[] = [
  { orderId: ID(1051), orderNumber: "NC-1051", issue: "no_rider", since: ago(22), kitchen: "Amara's Kitchen", problemId: null, detail: "4 offers sent" },
  { orderId: ID(1049), orderNumber: "NC-1049", issue: "kitchen_late", since: ago(6), kitchen: "Mama Tee's Pot", problemId: null, detail: null },
  { orderId: ID(1044), orderNumber: "NC-1044", issue: "rider_problem", since: ago(60), kitchen: "Fresh Squeeze Lekki", problemId: ID(9001), detail: "Can't Reach Customer" },
];

const activity: ActivityItem[] = [
  { id: 3, actor: "David", action: "application.approved", details: { applicant: "Amara's Kitchen" }, at: ago(56) },
  { id: 2, actor: "Kemi", action: "delivery.rider_assigned", details: { order_number: "NC-1039" }, at: ago(78) },
  { id: 1, actor: "David", action: "order.cancelled", details: { order_number: "NC-1031" }, at: ago(140) },
];

const row = (n: number, kitchen: string, area: string, status: AdminOrderRow["status"], total: number, extra: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
  id: ID(n),
  orderNumber: `NC-${n}`,
  kitchen,
  isFruitAndBlend: kitchen.includes("Squeeze"),
  area,
  status,
  rider: null,
  total,
  isTest: false,
  createdAt: ago(40),
  scheduledFor: null,
  kitchenNotifiedAt: null,
  refundStatus: "none",
  findingRiderSince: null,
  ...extra,
});

const orders: AdminOrderRow[] = [
  row(1051, "Amara's Kitchen", "Ikate", "ready_for_pickup", 11500, { findingRiderSince: ago(22) }),
  row(1050, "Fresh Squeeze Lekki", "Yaba", "preparing", 8200),
  row(1049, "Mama Tee's Pot", "Surulere", "awaiting_chef", 6400, { kitchenNotifiedAt: ago(6) }),
  row(1043, "Amara's Kitchen", "Ikate", "picked_up", 11000, { rider: "Musa Bello" }),
  row(1042, "Amara's Kitchen", "Lekki Phase 1", "picked_up", 11200, { rider: "Tunde Ade", isTest: true }),
];

const dispatch: DispatchDetail = {
  id: ID(1051),
  orderNumber: "NC-1051",
  status: "ready_for_pickup",
  kitchen: "Amara's Kitchen",
  pickupAddress: "Lekki Phase 1",
  area: "Ikate",
  deliveryAddress: "14 Ikate Road, Ikate",
  recipientName: "Bola",
  recipientPhone: "+2348030000009",
  kitchenPhone: "+2348030000002",
  items: [
    { name: "Ofada rice & ayamase", quantity: 2 },
    { name: "Grilled plantain", quantity: 1 },
  ],
  total: 11500,
  paymentStatus: "paid",
  refundStatus: "none",
  isTest: false,
  createdAt: ago(55),
  readyAt: ago(22),
  scheduledFor: null,
  cancelReason: null,
  declineReason: null,
  delivery: { id: ID(7051), status: "finding_rider", offersSent: 4, createdAt: ago(22), noRiderNotifiedAt: ago(8), rider: null, riderPhone: null },
  problems: [],
};

const riders: RiderOption[] = [
  { id: ID(501), name: "Musa Bello", vehicle: "Motorbike", km: 1.8, onTrip: true, seenAt: ago(0) },
  { id: ID(502), name: "Chidi Okafor", vehicle: "Motorbike", km: 3.4, onTrip: false, seenAt: ago(0) },
  { id: ID(503), name: "Segun Ola", vehicle: "Bicycle", km: null, onTrip: false, seenAt: ago(1) },
];

const queue: QueueItem[] = [
  { id: ID(301), kind: "application", role: "chef", name: "Adaeze Nwosu", area: "Surulere", since: ago(2 * 24 * 60 + 30), own: false },
  { id: ID(302), kind: "application", role: "dietitian", name: "Ngozi Eze", area: "Ikeja", since: ago(24 * 60), own: false },
  { id: ID(303), kind: "application", role: "fruit_and_blend", name: "Kola Adeyemi", area: "Yaba", since: ago(300), own: false },
  { id: ID(304), kind: "application", role: "rider", name: "Ibrahim Sule", area: "Lekki", since: ago(180), own: false },
];

const application: ReviewApplication = {
  id: ID(301),
  reference: "APP-7F3A21C9",
  role: "chef",
  status: "submitted",
  own: false,
  fullName: "Adaeze Nwosu",
  phone: "+2348031234567",
  email: "adaeze@example.com",
  dateOfBirth: "1988-04-02",
  submittedAt: ago(2 * 24 * 60 + 30),
  details: {
    kitchen_name: "Ada's Pot",
    operating_location: "Surulere, Lagos",
    cuisines: "Nigerian soups & swallow",
    years_experience: "8",
    about: "Home-style soups cooked fresh every morning.",
  },
  documents: [
    { kind: "id_card", label: "ID card", path: `${ID(1)}/applications/${ID(301)}/id_card-abcdefgh12.jpg`, name: "nin-slip.jpg", size: 1, uploaded_at: ago(3000), expires_at: null },
    { kind: "food_handler_certificate", label: "Health certificate", path: `${ID(1)}/applications/${ID(301)}/food_handler_certificate-abcdefgh12.pdf`, name: "health-cert.pdf", size: 1, uploaded_at: ago(3000), expires_at: "2027-06-30" },
    ...[1, 2, 3, 4].map((n) => ({
      kind: "kitchen_photos",
      label: "Kitchen photos",
      path: `${ID(1)}/applications/${ID(301)}/kitchen_photos-abcdefgh1${n}.jpg`,
      name: `kitchen-${n}.jpg`,
      size: 1,
      uploaded_at: ago(3000),
      expires_at: null,
    })),
  ],
  reviewNote: null,
  history: [],
};

const renewal: ReviewRenewal = {
  id: ID(401),
  role: "chef",
  owner: "Amara Obi",
  own: false,
  kind: "food_handler_certificate",
  label: "Health certificate",
  fileName: "health-cert-2027.pdf",
  expiresAt: "2027-12-31",
  createdAt: ago(240),
  status: "submitted",
  previousExpiresAt: "2026-12-28",
};

const SCREENS = ["overview", "orders", "orders-empty", "verification", "verification-renewal", "verification-empty"] as const;

export default function AdminPreview({ searchParams }: PageProps<"/design/admin">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/admin">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "overview";
  const counts = { all: 7, chef: 3, dietitian: 2, fruit_and_blend: 1, rider: 1, renewals: 2 };

  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="bg-forest text-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col">
        <div className="flex items-center gap-3 px-5 pt-5 pb-3 lg:pt-6 lg:pb-6">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-bright-green text-forest">
            <Leaf className="size-4" aria-hidden />
          </span>
          <span className="text-base font-bold">NutriChef Admin</span>
        </div>
        <nav aria-label="Admin" className="px-3 pb-3 lg:flex-1">
          <AdminNav sections={ADMIN_SECTION_KEYS} counts={{ orders: 3, verification: 7 }} />
        </nav>
      </aside>
      <div className="flex-1 lg:pl-60">
        <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary lg:px-8" aria-label="Preview screens">
          {SCREENS.map((s) => (
            <Link key={s} href={`/design/admin?screen=${s}`} className={s === which ? "underline" : ""}>
              {s}
            </Link>
          ))}
        </nav>
        <div className="mx-auto w-full max-w-6xl px-5 py-6 lg:px-8 lg:py-6">
          {which === "overview" ? (
            <OverviewView
              greeting="Good afternoon"
              firstName="David"
              dayLabel="Tuesday, 15 December"
              period="today"
              stats={stats}
              attention={attention}
              activity={activity}
              can={{ orders: true, verification: true, payouts: true, export: true }}
              now={NOW}
            />
          ) : which === "orders" || which === "orders-empty" ? (
            <OrdersView
              tab="live"
              search={which === "orders-empty" ? "zzz" : ""}
              counts={{ live: 5, attention: 3 }}
              orders={which === "orders-empty" ? [] : orders}
              attentionIds={attention.map((a) => a.orderId)}
              selected={which === "orders-empty" ? null : dispatch}
              riders={riders}
              canAct
              now={NOW}
            />
          ) : (
            <VerificationView
              filter={which === "verification-renewal" ? "renewals" : "all"}
              items={
                which === "verification-empty"
                  ? []
                  : which === "verification-renewal"
                    ? [{ id: ID(401), kind: "renewal", role: "chef", name: "Amara Obi", area: null, since: ago(240), own: false, label: "Health certificate" }]
                    : queue
              }
              counts={which === "verification-empty" ? { all: 0, chef: 0, dietitian: 0, fruit_and_blend: 0, rider: 0, renewals: 0 } : counts}
              oldest={which === "verification-empty" ? null : queue[0].since}
              application={which === "verification" ? application : null}
              renewal={which === "verification-renewal" ? renewal : null}
              now={NOW}
            />
          )}
        </div>
      </div>
    </div>
  );
}
