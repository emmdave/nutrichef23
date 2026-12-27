import Link from "next/link";
import { Bell, Bike, CalendarDays, ChefHat, ChevronDown, ChevronRight, CupSoda, Leaf, MapPin, ScanLine, ShoppingBag, Sparkles, Stethoscope, Utensils } from "lucide-react";
import type { ChefSummary } from "@/lib/marketplace/types";
import { CountBadge, NotifyDot } from "@/components/ui/badge";
import { ButtonLink, IconLink } from "@/components/ui/button";
import { HeroCard, SectionHeader } from "@/components/ui/card";
import { ActionPill, ServiceTile } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/field";
import { ChefCard } from "./chef-card";

export type HomeData = {
  greeting: string;
  firstName: string | null;
  deliverTo: string | null;
  unreadNotifications: number;
  cartCount: number;
  chefs: ChefSummary[];
  deliveryFrom: number | null;
};

/** Customer Home (canvas: "Home"). */
export function HomeView({ greeting, firstName, deliverTo, unreadNotifications, cartCount, chefs, deliveryFrom }: HomeData) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-4 pb-8">
      <header className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-button bg-mint text-primary">
          <MapPin className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] font-medium text-muted">Deliver to</span>
          <span className="flex items-center gap-1 truncate text-sm font-bold text-ink">
            {deliverTo ?? "Lagos"}
            {deliverTo ? null : <ChevronDown className="size-4 shrink-0" aria-hidden />}
          </span>
        </div>
        <IconLink href="/notifications" label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : "Notifications"}>
          <Bell className="size-5" aria-hidden />
          {unreadNotifications ? <NotifyDot className="top-2.5 right-3" label="" /> : null}
        </IconLink>
        <IconLink href="/cart" label={cartCount ? `Cart, ${cartCount} items` : "Cart"}>
          <ShoppingBag className="size-5" aria-hidden />
          <CountBadge count={cartCount} className="absolute -top-1.5 -right-1.5" label="" />
        </IconLink>
      </header>

      <div>
        <h1 className="text-[27px] leading-tight font-extrabold tracking-[-0.02em] text-ink">
          {firstName ? `${greeting}, ${firstName}` : greeting}
        </h1>
        <p className="mt-1 text-sm text-muted">Fresh meals, real chefs, expert nutrition.</p>
      </div>

      <form action="/explore" role="search">
        <SearchField label="Search meals or chefs" name="q" placeholder="Search meals or chefs" enterKeyHint="search" />
      </form>

      <nav aria-label="Services" className="grid grid-cols-4 gap-2">
        <ServiceTile href="/explore?tab=dishes" icon={<Utensils />} label="Meals" />
        <ServiceTile href="/explore" icon={<ChefHat />} label="Chefs" />
        <ServiceTile href="/fruit-and-blend" icon={<CupSoda />} label="Fruit & Blend" />
        <ServiceTile href="/dietitians" icon={<Stethoscope />} label="Dietitians" />
      </nav>

      <HeroCard
        eyebrow="Nutrition"
        title="Talk to a verified dietitian"
        aside={<Leaf className="size-9" strokeWidth={1.75} />}
        actions={
          <ButtonLink href="/dietitians" variant="secondary" size="md" className="rounded-full border-0" iconEnd={<ChevronRight className="size-4" aria-hidden />}>
            Book a session
          </ButtonLink>
        }
      >
        A meal plan built around your goals, then order it from our chefs.
      </HeroCard>

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <ActionPill href="/nutri/scan" icon={<ScanLine />}>Calorie scan</ActionPill>
        <ActionPill href="/nutri/plan" icon={<CalendarDays />}>Meal plan</ActionPill>
        <ActionPill href="/orders" icon={<Bike />}>Track order</ActionPill>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="top-chefs">
        <SectionHeader title={<span id="top-chefs">Top chefs near you</span>} action={chefs.length ? { label: "See all", href: "/explore" } : undefined} />
        {chefs.length ? (
          <div className="-mx-5 flex gap-3.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {chefs.map((chef, i) => (
              <ChefCard key={chef.id} chef={chef} deliveryFrom={deliveryFrom} priority={i < 2} />
            ))}
          </div>
        ) : (
          <EmptyState Icon={ChefHat} title="Chefs are on their way">
            Our first verified chefs appear here as soon as they&apos;re approved.
          </EmptyState>
        )}
      </section>

      <AskNutri />
    </main>
  );
}

/** Floating "Ask Nutri" button above the bottom navigation. */
function AskNutri() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[76px] z-10 mx-auto flex w-full max-w-md justify-end px-4">
      <Link
        href="/nutri"
        aria-label="Ask Nutri, your AI nutrition assistant"
        className="pointer-events-auto flex h-14 items-center gap-2.5 rounded-full bg-ink pr-[18px] pl-2 text-sm font-extrabold text-white shadow-float outline-none focus-visible:ring-2 focus-visible:ring-bright-green focus-visible:ring-offset-2"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-bright-green text-[#0b2a1c]">
          <Sparkles className="size-5" strokeWidth={2.2} aria-hidden />
        </span>
        Ask Nutri
      </Link>
    </div>
  );
}
