import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLE_FORMS } from "@/lib/applications/core";
import { documentState, type DocumentRecord } from "@/lib/chef/core";
import type { Dish, Earnings, Kitchen, KitchenOrder, TodayStats } from "@/lib/chef/server";
import { ChefAccountView } from "@/components/chef/account-view";
import { DishForm } from "@/components/chef/dish-form";
import { DocumentsView } from "@/components/chef/documents-view";
import { EarningsView } from "@/components/chef/earnings-view";
import { HoursForm } from "@/components/chef/hours-form";
import { MenuView } from "@/components/chef/menu-view";
import { KitchenOrdersView } from "@/components/chef/orders-view";
import { TodayView } from "@/components/chef/today-view";
import { BottomNav } from "@/components/nav/bottom-nav";
import { TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = { title: "Chef screens preview" };

// Development-only preview of the chef dashboard with canvas sample data. 404 in production.

const NOW = new Date("2026-12-14T15:40:00Z"); // 4:40 PM in Lagos
const USER = "5f607182-93a4-4b5c-8d6e-7f8091a2b3c4";
const ago = (mins: number) => new Date(NOW.getTime() - mins * 60_000).toISOString();

const kitchen: Kitchen = {
  id: "6a7b8c9d-0e1f-4a2b-9c3d-4e5f60718293",
  name: "Amara's Kitchen",
  ownerName: "Amara Obi",
  area: "Lekki",
  isOnline: true,
  verification: "verified",
  rating: 4.9,
  reviewCount: 128,
  prepTimeMins: 25,
  openingDays: ["mon", "tue", "wed", "thu", "fri", "sat"],
  opensAt: "10:00:00",
  closesAt: "20:00:00",
};

const base = { isTest: false, scheduledFor: null, declineReason: null, riderName: null, updatedAt: ago(1) };
const orders: KitchenOrder[] = [
  {
    ...base,
    id: "a1000000-0000-4000-8000-000000001043",
    orderNumber: "NC-1043",
    status: "awaiting_chef",
    customerFirstName: "Tolu",
    distanceKm: 2.1,
    subtotal: 10100,
    note: "Less pepper please",
    createdAt: ago(1),
    notifiedAt: ago(0.33),
    acceptedAt: null,
    readyBy: null,
    items: [
      { id: "i1", name: "Jollof rice & grilled chicken", quantity: 1, unitPrice: 4500, detail: null },
      { id: "i2", name: "Moi moi & pap bowl", quantity: 2, unitPrice: 2800, detail: null },
    ],
  },
  {
    ...base,
    id: "a1000000-0000-4000-8000-000000001042",
    orderNumber: "NC-1042",
    status: "preparing",
    customerFirstName: "Ada",
    distanceKm: 3.4,
    subtotal: 9700,
    note: null,
    createdAt: ago(20),
    notifiedAt: ago(20),
    acceptedAt: ago(18),
    readyBy: new Date(NOW.getTime() + 12 * 60_000).toISOString(),
    items: [
      { id: "i3", name: "Jollof rice & grilled chicken", quantity: 1, unitPrice: 4500, detail: null },
      { id: "i4", name: "Efo riro with fish & ofada", quantity: 1, unitPrice: 5200, detail: null },
    ],
  },
  {
    ...base,
    id: "a1000000-0000-4000-8000-000000001041",
    orderNumber: "NC-1041",
    status: "preparing",
    isTest: true,
    customerFirstName: "Kunle",
    distanceKm: 1.2,
    subtotal: 10100,
    note: "Less pepper please",
    createdAt: ago(6),
    notifiedAt: ago(6),
    acceptedAt: ago(5),
    readyBy: new Date(NOW.getTime() + 25 * 60_000).toISOString(),
    items: [
      { id: "i5", name: "Jollof rice & grilled chicken", quantity: 1, unitPrice: 4500, detail: null },
      { id: "i6", name: "Moi moi & pap bowl", quantity: 2, unitPrice: 2800, detail: null },
    ],
  },
  {
    ...base,
    id: "a1000000-0000-4000-8000-000000001039",
    orderNumber: "NC-1039",
    status: "rider_assigned",
    riderName: "Musa",
    customerFirstName: "Bisi",
    distanceKm: 4.0,
    subtotal: 9700,
    note: null,
    createdAt: ago(50),
    notifiedAt: ago(50),
    acceptedAt: ago(48),
    readyBy: ago(10),
    items: [{ id: "i7", name: "Efo riro with fish & ofada", quantity: 2, unitPrice: 4850, detail: null }],
  },
];
const done: KitchenOrder[] = [
  { ...orders[3], id: "d1", orderNumber: "NC-1031", status: "delivered", updatedAt: ago(26 * 60) },
  { ...orders[0], id: "d2", orderNumber: "NC-1030", status: "cancelled", declineReason: "Out of an ingredient", updatedAt: ago(28 * 60) },
];

const stats: TodayStats = { earnedToday: 0, ordersToday: 0, responseMins: 3, unread: 1 };

const dishes: Dish[] = [
  { id: "b1", name: "Jollof rice & grilled chicken", description: null, price: 4500, category: "Rice dishes", calories: 620, prep_minutes: 25, stock_quantity: null, is_available: true, image_url: null },
  { id: "b2", name: "Efo riro with fish & ofada", description: null, price: 5200, category: "Soups & swallow", calories: 540, prep_minutes: 30, stock_quantity: 6, is_available: true, image_url: null },
  { id: "b3", name: "Ofada sauce & plantain", description: null, price: 3800, category: "Rice dishes", calories: null, prep_minutes: 20, stock_quantity: null, is_available: false, image_url: null },
  { id: "b4", name: "Moi moi & pap bowl", description: null, price: 2800, category: "Breakfast", calories: 410, prep_minutes: 15, stock_quantity: null, is_available: true, image_url: null },
];

const earnings: Earnings = {
  rate: 10,
  payoutAccount: { bankName: "GTBank", accountNumber: "0123456789" },
  pendingSubtotals: [10100, 9700],
  withdrawals: [{ id: "w1", amount: 40000, status: "completed", createdAt: "2026-12-08T09:00:00Z" }],
  entries: [
    { id: "e1", orderNumber: "NC-1039", net: 8730, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: ago(20) },
    { id: "e2", orderNumber: "NC-1036", net: 21870, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: "2026-12-11T13:00:00Z" },
    { id: "e3", orderNumber: "NC-1034", net: 14400, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: "2026-12-10T13:00:00Z" },
    { id: "e4", orderNumber: "NC-1033", net: 9000, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: "2026-12-09T13:00:00Z" },
    { id: "e5", orderNumber: "NC-1032", net: 13500, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: "2026-12-08T13:00:00Z" },
    { id: "e6", orderNumber: "NC-1031", net: 6300, paid: 6300, feeRate: 10, status: "paid", isTest: false, createdAt: "2026-12-07T13:00:00Z" },
    { id: "e7", orderNumber: "NC-1029", net: 5000, paid: 0, feeRate: 10, status: "eligible", isTest: true, createdAt: "2026-12-12T13:00:00Z" },
  ],
};

const documents: DocumentRecord[] = [
  { kind: "id_card", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T10:00:00Z" },
  { kind: "food_handler_certificate", status: "approved", expiresAt: "2026-12-26", reviewNote: null, createdAt: "2026-01-01T10:00:00Z" },
  { kind: "kitchen_photos", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T10:00:00Z" },
];

const SCREENS = ["today", "today-quiet", "today-pending", "orders-new", "orders-preparing", "orders-ready", "orders-done", "menu", "menu-empty", "dish-new", "dish-edit", "earnings", "earnings-empty", "account", "documents", "hours"] as const;

export default function ChefPreview({ searchParams }: PageProps<"/design/chef">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/chef">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "today";
  const tabCounts = { new: 1, preparing: 2, ready: 1, done: 0 };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/chef?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which.startsWith("today") ? (
        <TodayView
          kitchen={which === "today-pending" ? { ...kitchen, verification: "pending", isOnline: false, rating: null } : kitchen}
          stats={which === "today" ? stats : { ...stats, earnedToday: 0, ordersToday: 0, unread: 0 }}
          newOrders={which === "today" ? [orders[0]] : []}
          inKitchen={which === "today" ? [orders[1]] : []}
          now={NOW}
        />
      ) : which.startsWith("orders-") ? (
        <KitchenOrdersView
          tab={which.slice(7) as "new" | "preparing" | "ready" | "done"}
          counts={tabCounts}
          orders={
            which === "orders-new" ? [orders[0]] : which === "orders-preparing" ? [orders[1], orders[2]] : which === "orders-ready" ? [orders[3]] : done
          }
          responseMins={3}
          now={NOW}
        />
      ) : which.startsWith("menu") ? (
        <MenuView dishes={which === "menu-empty" ? [] : dishes} category={null} />
      ) : which.startsWith("dish") ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/chef?screen=menu" title={which === "dish-new" ? "Add dish" : "Edit dish"} />
          <DishForm dish={which === "dish-new" ? null : dishes[0]} userId={USER} />
        </main>
      ) : which.startsWith("earnings") ? (
        <EarningsView earnings={which === "earnings-empty" ? { ...earnings, entries: [], withdrawals: [], pendingSubtotals: [], payoutAccount: null } : earnings} now={NOW} />
      ) : which === "account" ? (
        <ChefAccountView kitchen={kitchen} documents={documents} payoutAccount={earnings.payoutAccount} maxDeliveryKm={25} session={null} today={NOW} />
      ) : which === "documents" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/chef?screen=account" title="Verification documents" />
          <DocumentsView
            userId={USER}
            documents={ROLE_FORMS.chef.documents.map((def) => {
              const mine = documents.filter((d) => d.kind === def.kind);
              const s = documentState(mine, NOW);
              return { def, state: s.state, daysLeft: s.daysLeft, note: s.note, expiresAt: mine[0]?.expiresAt ?? null };
            })}
          />
        </main>
      ) : (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/chef?screen=account" title="Opening hours" />
          <HoursForm days={kitchen.openingDays} opensAt={kitchen.opensAt} closesAt={kitchen.closesAt} />
        </main>
      )}
      {which.startsWith("dish") || which === "documents" || which === "hours" ? null : <BottomNav app="chef" />}
    </div>
  );
}
