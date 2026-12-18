import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLE_FORMS } from "@/lib/applications/core";
import { documentState, type DocumentRecord } from "@/lib/chef/core";
import type { Earnings, KitchenOrder, TodayStats } from "@/lib/chef/server";
import type { Ingredient, Product, VendorShop } from "@/lib/vendor/server";
import { DocumentsView } from "@/components/chef/documents-view";
import { EarningsView } from "@/components/chef/earnings-view";
import { KitchenOrdersView } from "@/components/chef/orders-view";
import { BottomNav } from "@/components/nav/bottom-nav";
import { TopBar } from "@/components/ui/top-bar";
import { VendorAccountView } from "@/components/vendor/account-view";
import { IngredientForm } from "@/components/vendor/ingredient-form";
import { ProductForm } from "@/components/vendor/product-form";
import { VendorProductsView } from "@/components/vendor/products-view";
import { BuildYourOwnForm, ShopHoursForm } from "@/components/vendor/settings-forms";
import { VendorTodayView } from "@/components/vendor/today-view";
import { BlendBuilder } from "@/components/fruit-and-blend/blend-builder";
import { ShopView } from "@/components/fruit-and-blend/shop-view";
import { ShopsView } from "@/components/fruit-and-blend/shops-view";
import type { Shop, ShopSummary } from "@/lib/fruit-and-blend/queries";

export const metadata: Metadata = { title: "Fruit & Blend screens preview" };

// Development-only preview of the vendor dashboard with canvas sample data. 404 in production.

const NOW = new Date("2026-12-14T15:40:00Z");
const USER = "5f607182-93a4-4b5c-8d6e-7f8091a2b3c5";
const ago = (mins: number) => new Date(NOW.getTime() - mins * 60_000).toISOString();

const shop: VendorShop = {
  id: "7a7b8c9d-0e1f-4a2b-9c3d-4e5f60718294",
  name: "Squeeze Blends",
  area: "Lekki",
  isOnline: true,
  verification: "verified",
  customBlendPrice: 1500,
  prepTimeMins: 10,
  openingTime: "08:00:00",
  closingTime: "20:00:00",
  rating: 4.8,
};

const i = (id: string, name: string, unit: string, stock: number, kind: Ingredient["kind"], usedBy: string[], extra = 0): Ingredient => ({
  id,
  name,
  unit,
  stock,
  lowAt: 3,
  fullAt: 20,
  kind,
  inBuildYourOwn: kind !== "other",
  portion: 1,
  extraPrice: extra,
  calories: 60,
  usedBy,
});
const ingredients: Ingredient[] = [
  i("c1000000-0000-4000-8000-000000000001", "Pineapple", "pieces", 3, "fruit", ["Tropical green"]),
  i("c1000000-0000-4000-8000-000000000002", "Mango", "pieces", 14, "fruit", ["Tropical green", "Mango lassi"], 200),
  i("c1000000-0000-4000-8000-000000000003", "Banana", "bunches", 10, "fruit", []),
  i("c1000000-0000-4000-8000-000000000004", "Strawberries", "cups", 0, "fruit", ["Berry protein", "Pink bowl"], 300),
  i("c1000000-0000-4000-8000-000000000005", "Greek yoghurt", "cups", 6, "base", ["Mango lassi"]),
  i("c1000000-0000-4000-8000-000000000006", "Oats", "cups", 12, "boost", []),
];

const p = (id: string, name: string, price: number, category: string, recipe: [number, number][], extra: Partial<Product> = {}): Product => ({
  id,
  name,
  description: null,
  price,
  category,
  calories: 240,
  prepMinutes: 10,
  isAvailable: true,
  short: false,
  recipe: recipe.map(([idx, amount]) => ({ ingredientId: ingredients[idx].id, name: ingredients[idx].name, amount })),
  ...extra,
});
const products: Product[] = [
  p("d1000000-0000-4000-8000-000000000001", "Tropical green", 2500, "Smoothies", [[0, 1], [1, 1]]),
  p("d1000000-0000-4000-8000-000000000002", "Berry protein", 3000, "Smoothies", [[3, 1], [4, 1]], { short: true }),
  p("d1000000-0000-4000-8000-000000000003", "Mango lassi", 2200, "Smoothies", [[1, 1], [4, 1]]),
  p("d1000000-0000-4000-8000-000000000004", "Zobo fresh", 1200, "Fresh juice", [], { isAvailable: false }),
];

const base = { isTest: false, scheduledFor: null, declineReason: null, riderName: null, updatedAt: ago(1), note: null, distanceKm: 2.1 };
const orders: KitchenOrder[] = [
  {
    ...base,
    id: "a2000000-0000-4000-8000-000000001050",
    orderNumber: "NC-1050",
    status: "awaiting_chef",
    customerFirstName: "Tolu",
    subtotal: 6700,
    createdAt: ago(1),
    notifiedAt: ago(0.33),
    acceptedAt: null,
    readyBy: null,
    items: [
      { id: "j1", name: "Tropical green", quantity: 2, unitPrice: 2500, detail: null },
      { id: "j2", name: "Custom blend", quantity: 1, unitPrice: 1700, detail: "Milk, Mango, Banana, Oats, no added sugar" },
    ],
  },
  {
    ...base,
    id: "a2000000-0000-4000-8000-000000001048",
    orderNumber: "NC-1048",
    status: "preparing",
    customerFirstName: "Ada",
    subtotal: 4200,
    createdAt: ago(8),
    notifiedAt: ago(8),
    acceptedAt: ago(6),
    readyBy: new Date(NOW.getTime() + 4 * 60_000).toISOString(),
    items: [
      { id: "j3", name: "Berry protein", quantity: 1, unitPrice: 3000, detail: null },
      { id: "j4", name: "Zobo fresh", quantity: 1, unitPrice: 1200, detail: null },
    ],
  },
  {
    ...base,
    id: "a2000000-0000-4000-8000-000000001046",
    orderNumber: "NC-1046",
    status: "rider_assigned",
    riderName: "Musa",
    customerFirstName: "Bisi",
    subtotal: 2500,
    createdAt: ago(20),
    notifiedAt: ago(20),
    acceptedAt: ago(19),
    readyBy: ago(5),
    items: [{ id: "j5", name: "Tropical green", quantity: 1, unitPrice: 2500, detail: null }],
  },
];

const stats: TodayStats = { earnedToday: 18400, ordersToday: 7, responseMins: 3, unread: 0 };

const earnings: Earnings = {
  rate: 10,
  payoutAccount: { bankName: "GTBank", accountNumber: "0123456789" },
  pendingSubtotals: [6700, 4200],
  withdrawals: [],
  entries: [
    { id: "e1", orderNumber: "NC-1046", net: 2250, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: ago(5) },
    { id: "e2", orderNumber: "NC-1040", net: 5400, paid: 0, feeRate: 10, status: "eligible", isTest: false, createdAt: "2026-12-12T13:00:00Z" },
  ],
};

const documents: DocumentRecord[] = [
  { kind: "id_card", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T10:00:00Z" },
  { kind: "food_handler_certificate", status: "approved", expiresAt: "2027-06-30", reviewNote: null, createdAt: "2026-07-01T10:00:00Z" },
  { kind: "shop_photos", status: "approved", expiresAt: null, reviewNote: null, createdAt: "2026-10-01T10:00:00Z" },
];

const summary: ShopSummary = {
  id: shop.id,
  name: shop.name,
  tagline: "Fresh juice · smoothies · fruit bowls · 10 min",
  description: "Cold-pressed juice and smoothies made to order in Lekki Phase 1.",
  area: "Lekki",
  imageUrl: null,
  isOpen: true,
  rating: "4.8",
  reviewCount: 96,
  etaMins: 25,
  buildYourOwn: true,
};
const customerShop: Shop = {
  shop: summary,
  products: products
    .filter((x) => !x.short)
    .map((x) => ({
      id: x.id,
      name: x.name,
      description: x.description,
      price: x.price,
      calories: x.calories,
      category: x.category,
      imageUrl: null,
      available: x.isAvailable,
      ingredientsText: x.recipe.map((r) => r.name).join(", ") || null,
    })),
  builder: {
    basePrice: 1500,
    ingredients: [
      { id: "e1", name: "Milk", kind: "base", extraPrice: 0, calories: 100, inStock: true, inBuildYourOwn: true },
      { id: "e2", name: "Greek yoghurt", kind: "base", extraPrice: 300, calories: 120, inStock: true, inBuildYourOwn: true },
      { id: "e3", name: "Mango", kind: "fruit", extraPrice: 200, calories: 60, inStock: true, inBuildYourOwn: true },
      { id: "e4", name: "Banana", kind: "fruit", extraPrice: 0, calories: 90, inStock: true, inBuildYourOwn: true },
      { id: "e5", name: "Pineapple", kind: "fruit", extraPrice: 0, calories: 50, inStock: true, inBuildYourOwn: true },
      { id: "e6", name: "Strawberries", kind: "fruit", extraPrice: 300, calories: 30, inStock: false, inBuildYourOwn: true },
      { id: "e7", name: "Oats", kind: "boost", extraPrice: 100, calories: 150, inStock: true, inBuildYourOwn: true },
      { id: "e8", name: "Chia seeds", kind: "boost", extraPrice: 200, calories: 60, inStock: true, inBuildYourOwn: true },
    ],
  },
};

const SCREENS = ["shop-list", "shop", "shop-blend", "today", "today-quiet", "today-pending", "orders-new", "orders-preparing", "orders-ready", "products", "products-blends", "products-empty", "ingredient-new", "ingredient-edit", "product-edit", "build-your-own", "earnings", "account", "documents", "hours"] as const;

export default function VendorPreview({ searchParams }: PageProps<"/design/vendor">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/vendor">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "today";
  const detail = ["shop", "shop-blend", "ingredient-new", "ingredient-edit", "product-edit", "build-your-own", "documents", "hours"].includes(which);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/vendor?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which === "shop-list" ? (
        <ShopsView shops={[summary, { ...summary, id: "s2", name: "Juice Lab Yaba", isOpen: false, buildYourOwn: false, rating: null, reviewCount: 0 }]} />
      ) : which === "shop" ? (
        <ShopView data={customerShop} cart={{ quantities: { [products[0].id]: 2 }, otherKitchen: null, extra: { count: 1, subtotal: 1800 } }} />
      ) : which === "shop-blend" ? (
        <BlendBuilder shop={{ id: shop.id, name: shop.name }} basePrice={1500} ingredients={customerShop.builder!.ingredients} />
      ) : which.startsWith("today") ? (
        <VendorTodayView
          shop={which === "today-pending" ? { ...shop, verification: "pending", isOnline: false } : which === "today-quiet" ? { ...shop, isOnline: false } : shop}
          stats={which === "today" ? stats : { ...stats, earnedToday: 0, ordersToday: 0 }}
          ingredients={which === "today" ? ingredients : []}
          newOrders={which === "today" ? [orders[0]] : []}
          queue={which === "today" ? [orders[1], orders[2]] : []}
          now={NOW}
        />
      ) : which.startsWith("orders-") ? (
        <KitchenOrdersView
          kind="fruit_and_blend"
          tab={which.slice(7) as "new" | "preparing" | "ready"}
          counts={{ new: 1, preparing: 1, ready: 1, done: 0 }}
          orders={which === "orders-new" ? [orders[0]] : which === "orders-preparing" ? [orders[1]] : [orders[2]]}
          responseMins={3}
          now={NOW}
        />
      ) : which.startsWith("products") ? (
        <VendorProductsView
          shop={shop}
          tab={which === "products-blends" ? "blends" : "ingredients"}
          ingredients={which === "products-empty" ? [] : ingredients}
          products={which === "products-empty" ? [] : products}
        />
      ) : which.startsWith("ingredient") ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/vendor?screen=products" title={which === "ingredient-new" ? "Add ingredient" : "Edit ingredient"} />
          <IngredientForm ingredient={which === "ingredient-new" ? null : ingredients[1]} />
        </main>
      ) : which === "product-edit" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/vendor?screen=products-blends" title="Edit product" />
          <ProductForm product={products[0]} ingredients={ingredients} />
        </main>
      ) : which === "build-your-own" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/vendor?screen=products-blends" title="Build your own blend" />
          <BuildYourOwnForm price={shop.customBlendPrice} offered={ingredients.filter((x) => x.inBuildYourOwn).map((x) => ({ name: x.name, kind: x.kind, extraPrice: x.extraPrice }))} />
        </main>
      ) : which === "earnings" ? (
        <EarningsView earnings={earnings} now={NOW} />
      ) : which === "account" ? (
        <VendorAccountView shop={shop} documents={documents} payoutAccount={earnings.payoutAccount} session={null} today={NOW} />
      ) : which === "documents" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/vendor?screen=account" title="Verification documents" />
          <DocumentsView
            userId={USER}
            role="fruit_and_blend"
            documents={ROLE_FORMS.fruit_and_blend.documents.map((def) => {
              const mine = documents.filter((d) => d.kind === def.kind);
              const s = documentState(mine, NOW);
              return { def, state: s.state, daysLeft: s.daysLeft, note: s.note, expiresAt: mine[0]?.expiresAt ?? null };
            })}
          />
        </main>
      ) : (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/vendor?screen=account" title="Opening hours" />
          <ShopHoursForm opensAt={shop.openingTime} closesAt={shop.closingTime} />
        </main>
      )}
      {detail ? null : <BottomNav app={which.startsWith("shop") ? "customer" : "fruit_and_blend"} />}
    </div>
  );
}
