import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { RiderEarnings, RiderHome, RiderTrip, TripSummary } from "@/lib/rider/server";
import { BottomNav } from "@/components/nav/bottom-nav";
import { RiderEarningsView } from "@/components/rider/earnings-view";
import { RiderHomeView } from "@/components/rider/home-view";
import { ProblemForm } from "@/components/rider/problem-form";
import { TripView } from "@/components/rider/trip-view";
import { TripsView } from "@/components/rider/trips-view";
import { TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = { title: "Rider screens preview" };

// Development-only preview of the rider app with canvas sample data. 404 in production.

const NOW = new Date("2026-12-14T16:20:00Z"); // 5:20 PM in Lagos
const ago = (mins: number) => new Date(NOW.getTime() - mins * 60_000).toISOString();

const home: RiderHome = {
  name: "Musa Bello",
  availability: "available",
  vehicle: "bike",
  offer: null,
  activeTripId: null,
  today: { earned: 1760, deliveries: 2, hours: 3.5 },
  busyArea: { area: "Victoria Island", requests: 6 },
};

const trip: RiderTrip = {
  id: "d1000000-0000-4000-8000-000000001043",
  orderId: "a1000000-0000-4000-8000-000000001043",
  orderNumber: "NC-1043",
  status: "picked_up",
  isTest: false,
  fee: 800,
  kitchen: { name: "Amara's Kitchen", address: "5 Admiralty Way, Lekki Phase 1", position: { lat: 6.4474, lng: 3.47 }, phone: null },
  customer: {
    firstName: "Tolu",
    address: "14 Fola Osibo Road, Ikate, Lagos",
    landmark: "Blue gate opposite the pharmacy",
    instructions: null,
    phone: "+2348030000009",
    position: { lat: 6.44, lng: 3.49 },
  },
  itemCount: 2,
  acceptedAt: ago(30),
  pickedUpAt: ago(22),
  deliveredAt: null,
  rider: { position: { lat: 6.4452, lng: 3.4811 }, vehicle: "bike" },
  roadMultiplier: 1.4,
};

const trips: TripSummary[] = [
  { id: trip.id, orderNumber: "NC-1043", status: "picked_up", kitchenName: "Amara's Kitchen", dropArea: "Ikate", distanceKm: 4.6, fee: 800, acceptedAt: ago(30), deliveredAt: null },
  { id: "d2", orderNumber: "NC-1039", status: "delivered", kitchenName: "Zainab's Kitchen", dropArea: "Victoria Island", distanceKm: 6.1, fee: 960, acceptedAt: ago(130), deliveredAt: ago(100) },
  { id: "d3", orderNumber: "NC-1031", status: "delivered", kitchenName: "Amara's Kitchen", dropArea: "Lekki Phase 1", distanceKm: 2.2, fee: 800, acceptedAt: ago(1500), deliveredAt: ago(1480) },
];

const earnings: RiderEarnings = {
  entries: [
    { id: "l1", orderNumber: "NC-1043", net: 800, paid: 0, feeRate: 20, status: "eligible", isTest: false, createdAt: ago(6), distanceKm: 4.6, area: "Ikate" },
    { id: "l2", orderNumber: "NC-1039", net: 960, paid: 0, feeRate: 20, status: "eligible", isTest: false, createdAt: ago(100), distanceKm: 6.1, area: "Victoria Island" },
    { id: "l3", orderNumber: "NC-1031", net: 800, paid: 800, feeRate: 20, status: "paid", isTest: false, createdAt: ago(1480), distanceKm: 2.2, area: "Lekki Phase 1" },
  ],
  withdrawals: [{ id: "w1", amount: 800, status: "completed", createdAt: ago(1400) }],
  week: { trips: 3, km: 12.9, earned: 2560 },
  platformPercent: 20,
  payoutAccount: "0123456789",
};

const SCREENS = ["home", "home-offline", "offer", "trip-pickup", "trip-deliver", "trip-done", "problem", "trips", "trips-empty", "earnings", "earnings-empty"] as const;

export default function RiderPreview({ searchParams }: PageProps<"/design/rider">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/rider">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "home";
  // The offer countdown runs on the real clock, so give it 25 real seconds.
  await connection();
  const realNow = new Date();
  const offer = {
    id: "d4000000-0000-4000-8000-000000001044",
    orderNumber: "NC-1044",
    fee: 960,
    expiresAt: new Date(realNow.getTime() + 25_000).toISOString(),
    offeredAt: realNow.toISOString(),
    pickupName: "Amara's Kitchen",
    pickupArea: "Lekki Phase 1",
    pickupKm: 1.2,
    dropArea: "Ikate",
    tripKm: 3.4,
    isFruitAndBlend: false,
  };
  const withNav = ["home", "home-offline", "offer", "trips", "trips-empty", "earnings", "earnings-empty"].includes(which);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/rider?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which === "home" ? (
        <RiderHomeView home={home} now={NOW} />
      ) : which === "home-offline" ? (
        <RiderHomeView home={{ ...home, availability: "offline", busyArea: null, today: { earned: 0, deliveries: 0, hours: 0 } }} now={NOW} />
      ) : which === "offer" ? (
        <RiderHomeView home={{ ...home, offer }} now={realNow} />
      ) : which.startsWith("trip-") ? (
        <TripView
          trip={
            which === "trip-pickup"
              ? { ...trip, status: "rider_assigned", pickedUpAt: null, rider: { ...trip.rider, position: { lat: 6.452, lng: 3.475 } } }
              : which === "trip-done"
                ? { ...trip, status: "delivered", deliveredAt: ago(1) }
                : trip
          }
        />
      ) : which === "problem" ? (
        <main className="flex flex-1 flex-col">
          <TopBar backHref="/design/rider?screen=trip-pickup" title="Report a problem" subtitle="#NC-1043 · Amara's Kitchen" />
          <ProblemForm requestId={trip.id} phase="to_kitchen" />
        </main>
      ) : which.startsWith("trips") ? (
        <TripsView trips={which === "trips-empty" ? [] : trips} now={NOW} />
      ) : (
        <RiderEarningsView
          earnings={which === "earnings-empty" ? { ...earnings, entries: [], withdrawals: [], week: { trips: 0, km: 0, earned: 0 }, payoutAccount: null } : earnings}
          now={NOW}
          delivered={which === "earnings" ? "NC-1043" : null}
        />
      )}
      {withNav ? <BottomNav app="rider" /> : null}
    </div>
  );
}
