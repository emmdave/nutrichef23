import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ChefDetails, DishResult, MenuItem, Review } from "@/lib/marketplace/types";
import { HomeView } from "@/components/customer/home-view";
import { ExploreView } from "@/components/customer/explore-view";
import { StorefrontView, parseStorefrontTab } from "@/components/customer/storefront-view";
import { BottomNav } from "@/components/nav/bottom-nav";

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
        {["home", "home-empty", "explore", "dishes", "store", "store-cart", "store-other", "about", "reviews"].map((s) => (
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
