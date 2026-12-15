import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ChefDetails, DishResult, MenuItem, Review } from "@/lib/marketplace/types";
import { HomeView } from "@/components/customer/home-view";
import { ExploreView } from "@/components/customer/explore-view";
import { StorefrontView, parseStorefrontTab } from "@/components/customer/storefront-view";
import { BottomNav } from "@/components/nav/bottom-nav";
import { CheckoutView } from "@/components/customer/checkout-view";
import type { CheckoutData } from "@/lib/checkout/server";
import { OrderTrackingView } from "@/components/customer/order-tracking-view";
import { OrdersView } from "@/components/customer/orders-view";
import type { OrderStatus } from "@/lib/tracking/core";
import type { OrderSummary, OrderTracking } from "@/lib/tracking/server";
import { DietitiansView } from "@/components/customer/dietitians-view";
import { BookingView } from "@/components/customer/booking-view";
import { AppointmentsView } from "@/components/customer/appointments-view";
import { AppointmentView } from "@/components/customer/appointment-view";
import type { AppointmentSummary, BookingData, DietitianDetails } from "@/lib/consultations/server";

export const metadata: Metadata = { title: "Customer screens preview" };

// Development-only preview of the customer screens with the canvas's sample data, so they can be
// checked without signing in or seeding the database. 404 in production.

const amara: ChefDetails = {
  id: "8a1f2c34-5b6d-4e7f-8a9b-0c1d2e3f4a5b",
  name: "Chef Amara Obi",
  kitchenName: "Amara's Kitchen",
  cuisine: "Nigerian · Local",
  area: "Lekki",
  imageUrl: null,
  coverUrl: null,
  rating: "4.9",
  reviewCount: 128,
  isOpen: true,
  etaMins: 35,
  bio: "Home cook for 12 years. Party jollof, native soups and light, balanced lunches for busy Lekki offices.",
  city: "Lagos",
  serviceAreas: ["Lekki", "Ajah", "Victoria Island"],
  specialties: ["Local", "Soups", "Low-oil options"],
  yearsExperience: 12,
  prepMins: 20,
};
const zainab: ChefDetails = { ...amara, id: "1b2c3d4e-5f60-4718-9a2b-3c4d5e6f7a8b", name: "Chef Zainab Yusuf", cuisine: "Healthy · Vegan", rating: "4.8", isOpen: false, etaMins: 40, area: "Yaba" };
const tunde: ChefDetails = { ...amara, id: "2c3d4e5f-6071-4829-8b3c-4d5e6f7a8b9c", name: "Chef Tunde Bakare", cuisine: "Grills · Seafood", rating: null, reviewCount: 0, etaMins: null, area: "Ikeja" };

const menu: MenuItem[] = [
  { id: "3d4e5f60-7182-4930-9c4d-5e6f7a8b9c0d", name: "Jollof rice & grilled chicken", description: "Smoky party jollof, peppered chicken, plantain.", price: 4500, calories: 620, category: null, imageUrl: null, available: true },
  { id: "4e5f6071-8293-4a41-8d5e-6f7a8b9c0d1e", name: "Efo riro with fish & ofada", description: "Spinach stew, titus fish, unpolished rice.", price: 5200, calories: 540, category: null, imageUrl: null, available: true },
  { id: "5f607182-93a4-4b52-9e6f-7a8b9c0d1e2f", name: "Moi moi & pap bowl", description: "Steamed bean pudding, light pap, egg.", price: 2800, calories: 410, category: null, imageUrl: null, available: true },
  { id: "60718293-a4b5-4c63-8f70-8b9c0d1e2f30", name: "Ofada sauce & yam", description: "Green pepper sauce, assorted meat, boiled yam.", price: 3900, calories: 580, category: null, imageUrl: null, available: false },
];
const reviews: Review[] = [
  { id: "r1", rating: 5, comment: "The jollof tasted like a proper owambe. Arrived hot.", createdAt: "2026-12-10T13:00:00Z" },
  { id: "r2", rating: 4, comment: "Efo riro was great, a little more pepper than I like.", createdAt: "2026-12-02T18:30:00Z" },
];
function checkoutSample(which: string): CheckoutData {
  const lines = menu.slice(0, 2).map((m) => ({
    key: m.id,
    menu_item_id: m.id,
    blend: null,
    detail: null,
    quantity: 1,
    name: m.name,
    price: m.price,
    calories: m.calories,
    stock: null,
    kitchen: { type: "chef" as const, id: amara.id, name: amara.name },
  }));
  const noAddress = which === "checkout-new";
  return {
    cart: { lines, kitchen: lines[0].kitchen, count: 2, subtotal: 9700 },
    kitchen: { ...lines[0].kitchen, isOpen: which !== "checkout-closed", etaMins: 35 },
    address: noAddress
      ? null
      : { id: "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", label: "Home", fullAddress: "[Street address], Lekki Phase 1", city: "Lagos", landmark: null, recipientName: "David", recipientPhone: "+2348031234567", instructions: null, isDefault: true },
    hasAddresses: !noAddress,
    delivery: noAddress ? null : { fee: 1000, distanceKm: null, tooFar: false },
    serviceRule: { type: "fixed", value: 500 },
    totals: { subtotal: 9700, delivery: noAddress ? 0 : 1000, service: 500, total: noAddress ? 10200 : 11200 },
    payments: { available: true, provider: "test", isTest: true },
    ordersPaused: false,
  };
}

const TRACK: Record<string, OrderStatus> = {
  "track-waiting": "awaiting_chef",
  "track-preparing": "preparing",
  "track-rider": "rider_assigned",
  "track-onway": "picked_up",
  "track-locked": "arriving",
  "track-delivered": "delivered",
  "track-cancelled": "cancelled",
};

function trackingSample(which: string): OrderTracking {
  const status = TRACK[which];
  const onTheWay = status === "picked_up" || status === "arriving";
  return {
    id: "9b0c1d2e-3f40-4a51-8b62-7c8d9e0f1a2b",
    orderNumber: "NC-1042",
    status,
    isTest: true,
    kitchenName: "Chef Amara",
    createdAt: "2026-12-14T13:05:00Z",
    scheduledFor: null,
    items: menu.slice(0, 2).map((m) => ({ id: m.id, name: m.name, quantity: 1, unitPrice: m.price })),
    totals: { subtotal: 9700, delivery: 1000, service: 500, discount: 0, total: 11200 },
    delivery: { address: "[Street address], Lekki Phase 1, Lagos", area: "Lekki Phase 1", destination: { lat: 6.4474, lng: 3.472 }, pickup: { lat: 6.43, lng: 3.42 } },
    code: { value: "4821", locked: which === "track-locked" },
    rider: { name: "[Rider name]", phone: "+2348031234567", vehicle: "bike", position: onTheWay ? { lat: 6.44, lng: 3.45 } : null },
    etaMins: onTheWay ? 18 : null,
    progress: status === "delivered" ? 1 : onTheWay ? 0.45 : 0,
  };
}

const orderList: OrderSummary[] = [
  { id: "9b0c1d2e-3f40-4a51-8b62-7c8d9e0f1a2b", orderNumber: "NC-1042", status: "picked_up", kitchenName: "Chef Amara", total: 11200, createdAt: "2026-12-14T13:05:00Z", isTest: true },
  { id: "8a9b0c1d-2e3f-4a40-9b51-6c7d8e9f0a1b", orderNumber: "NC-0987", status: "delivered", kitchenName: "Chef Zainab Yusuf", total: 7400, createdAt: "2026-12-10T12:40:00Z", isTest: false },
  { id: "7f8a9b0c-1d2e-4f3a-8a40-5b6c7d8e9f0a", orderNumber: "NC-0951", status: "cancelled", kitchenName: "Chef Tunde Bakare", total: 5300, createdAt: "2026-12-06T19:15:00Z", isTest: false },
];

const dietitian: DietitianDetails = {
  id: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  name: "[Dietitian name]",
  title: "[Dietitian name], RD",
  specialtyLine: "Weight management · Diabetes",
  photoUrl: null,
  experienceYears: 9,
  languages: ["English", "Yoruba"],
  rating: 4.9,
  reviewCount: 64,
  durationMins: 30,
  fee: 7500,
  acceptingBookings: true,
  bio: "Registered dietitian helping busy Lagos professionals manage weight and blood sugar with Nigerian food they already love.",
  city: "Lagos",
  topics: ["Weight management", "Diabetes"],
};
const dietitian2: DietitianDetails = { ...dietitian, id: "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e", name: "[Second dietitian]", title: "[Second dietitian], RD", specialtyLine: "Pregnancy · Gut health", rating: null, reviewCount: 0, fee: 6000 };

function bookingSample(which: string): BookingData {
  // Sat 5 to Thu 10 Dec 2026, Lagos time, like the canvas; 5:00 PM on Mon 7 is taken.
  const times = ["09:00", "11:30", "13:00", "15:30", "18:30"];
  const slots = which === "book-full" ? [] : ["05", "07", "08", "09", "10"].flatMap((d) => times.map((t) => `2026-12-${d}T${t}:00+01:00`));
  return { dietitian, slots: slots.map((s) => new Date(s).toISOString()), serviceFee: 0, total: 7500, payments: { available: true, provider: "test", isTest: true }, bookingsPaused: false };
}

const appointmentList: AppointmentSummary[] = [
  { id: "c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f", reference: "DC-482913", dietitianId: dietitian.id, dietitianUserId: "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", dietitianName: "[Dietitian name]", type: "chat", scheduledAt: "2026-12-15T10:30:00Z", durationMins: 30, status: "booked", fee: 7500, serviceFee: 0, total: 7500, isTest: true, paid: false, refundStatus: "none", cancellationReason: null },
  { id: "d4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70", reference: "DC-310482", dietitianId: dietitian.id, dietitianUserId: "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", dietitianName: "[Dietitian name]", type: "chat", scheduledAt: "2026-12-01T09:00:00Z", durationMins: 30, status: "completed", fee: 7500, serviceFee: 0, total: 7500, isTest: false, paid: true, refundStatus: "none", cancellationReason: null },
  { id: "e5f6a7b8-c9d0-4e1f-8a2b-3c4d5e6f7081", reference: "DC-201744", dietitianId: dietitian2.id, dietitianUserId: "6f708192-a3b4-4c5d-9e6f-708192a3b4c5", dietitianName: "[Second dietitian]", type: "chat", scheduledAt: "2026-11-20T14:00:00Z", durationMins: 30, status: "cancelled", fee: 6000, serviceFee: 0, total: 6000, isTest: false, paid: true, refundStatus: "pending", cancellationReason: "Cancelled by patient" },
];

const dishes: DishResult[] = menu.slice(0, 3).map((m) => ({ ...m, chefId: amara.id, chefName: amara.name }));

export default function CustomerPreview({ searchParams }: PageProps<"/design/customer">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/customer">["searchParams"] }) {
  const { screen, tab } = await searchParams;
  const which = typeof screen === "string" ? screen : "home";

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {["home", "home-empty", "explore", "dishes", "store", "store-cart", "store-other", "about", "reviews", "checkout", "checkout-new", "checkout-closed", "orders", "orders-empty", ...Object.keys(TRACK), "dietitians", "dietitians-empty", "book", "book-full", "appointments", "appointments-empty", "appointment", "appointment-cancelled"].map((s) => (
          <Link key={s} href={`/design/customer?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which.startsWith("home") ? (
        <>
          <HomeView
            greeting="Good afternoon"
            firstName="David"
            deliverTo="Lekki Phase 1, Lagos"
            unreadNotifications={1}
            cartCount={2}
            chefs={which === "home-empty" ? [] : [amara, zainab, tunde]}
            deliveryFrom={1000}
          />
          <BottomNav app="customer" />
        </>
      ) : which.startsWith("checkout") ? (
        <CheckoutView data={checkoutSample(which)} checkoutReference="00000000-0000-4000-8000-000000000000" schedule={{ min: "2026-12-14T15:15", max: "2026-12-21T14:20" }} />
      ) : which.startsWith("track-") && TRACK[which] ? (
        <OrderTrackingView order={trackingSample(which)} live={false} now={new Date("2026-12-14T13:30:00Z")} />
      ) : which.startsWith("orders") ? (
        <>
          <OrdersView orders={which === "orders-empty" ? [] : orderList} now={new Date("2026-12-14T13:30:00Z")} />
          <BottomNav app="customer" />
        </>
      ) : which.startsWith("dietitians") ? (
        <DietitiansView dietitians={which === "dietitians-empty" ? [] : [dietitian, dietitian2]} goal={null} />
      ) : which.startsWith("book") ? (
        <BookingView data={bookingSample(which)} checkoutReference="00000000-0000-4000-8000-000000000000" />
      ) : which.startsWith("appointments") ? (
        <AppointmentsView appointments={which === "appointments-empty" ? [] : appointmentList} now={new Date("2026-12-14T13:30:00Z")} />
      ) : which.startsWith("appointment") ? (
        <AppointmentView appointment={which === "appointment-cancelled" ? appointmentList[2] : appointmentList[0]} />
      ) : which === "explore" ? (
        <ExploreView tab="chefs" q="" cuisines={["Grills", "Healthy", "Nigerian"]} chefs={[amara, zainab, tunde]} dishes={[]} />
      ) : which === "dishes" ? (
        <ExploreView tab="dishes" q="rice" cuisines={[]} chefs={[]} dishes={dishes} />
      ) : (
        <StorefrontView
          chef={amara}
          menu={menu}
          reviews={reviews}
          tab={which === "about" || which === "reviews" ? which : parseStorefrontTab(typeof tab === "string" ? tab : undefined)}
          cart={
            which === "store-cart"
              ? { quantities: { [menu[0].id]: 1, [menu[1].id]: 1 }, otherKitchen: null }
              : which === "store-other"
                ? { quantities: {}, otherKitchen: "Chef Zainab Yusuf" }
                : { quantities: {}, otherKitchen: null }
          }
          deliveryFrom={1000}
          basePath="/design/customer"
        />
      )}
    </div>
  );
}
