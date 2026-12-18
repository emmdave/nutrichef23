import { ChefHat, ChevronLeft, MessageSquareText, ShieldCheck, Star, UtensilsCrossed } from "lucide-react";
import { formatNaira } from "@/lib/format";
import type { ChefDetails, MenuItem, Review, StorefrontCart } from "@/lib/marketplace/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge, Tag } from "@/components/ui/badge";
import { IconLink } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { UnderlineTabs } from "@/components/ui/tabs";
import { FoodPhoto, isOwnPhoto } from "./food-photo";
import { StorefrontMenu } from "./storefront-menu";

export type StorefrontTab = "menu" | "about" | "reviews";

export function parseStorefrontTab(value: string | undefined): StorefrontTab {
  return value === "about" || value === "reviews" ? value : "menu";
}

/** Chef storefront (canvas: "Chef storefront"). Data comes from the page; this only lays it out. */
export function StorefrontView({
  chef,
  menu,
  reviews,
  tab,
  cart,
  deliveryFrom,
  basePath,
}: {
  chef: ChefDetails;
  menu: MenuItem[];
  reviews: Review[] | null;
  tab: StorefrontTab;
  cart: StorefrontCart;
  deliveryFrom: number | null;
  /** The storefront's own path, for the tab links. */
  basePath: string;
}) {
  return (
    <main className="flex flex-1 flex-col pb-32">
      <div className="relative">
        <FoodPhoto src={chef.coverUrl} alt="" seed={chef.id} sizes="(max-width: 448px) 100vw, 448px" priority className="h-[210px]" iconClassName="size-8" />
        <div className="absolute inset-x-5 top-4 flex justify-between">
          <IconLink href="/" label="Back" tone="plain">
            <ChevronLeft className="size-5" aria-hidden />
          </IconLink>
        </div>
      </div>

      <Card padding="none" className="relative z-[1] mx-4 -mt-9 flex flex-col gap-3.5 rounded-[20px] p-4">
        <div className="flex items-center gap-3">
          {isOwnPhoto(chef.imageUrl) && chef.imageUrl !== chef.coverUrl ? (
            <FoodPhoto src={chef.imageUrl} alt="" seed={chef.id} sizes="56px" className="size-14 shrink-0 rounded-full" />
          ) : (
            <Avatar name={chef.name.replace(/^chef\s+/i, "")} size="lg" />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-[19px] font-extrabold text-ink">{chef.name}</h1>
              <ShieldCheck className="size-[18px] shrink-0 text-primary" aria-label="Verified chef" />
            </div>
            <p className="truncate text-[13px] text-muted">{[chef.cuisine, chef.area].filter(Boolean).join(" · ")}</p>
          </div>
          {!chef.isOpen ? <Badge tone="neutral">Closed now</Badge> : null}
        </div>
        <dl className="grid grid-cols-3 border-t border-sunken pt-3 text-center">
          <Fact label="Rating" value={chef.rating ?? "New"} />
          <Fact label="Delivery time" value={chef.etaMins ? `${chef.etaMins} min` : "—"} className="border-x border-sunken" />
          <Fact label="Delivery fee" value={deliveryFrom !== null ? formatNaira(deliveryFrom) : "—"} />
        </dl>
      </Card>

      <UnderlineTabs
        label={`${chef.name} storefront`}
        value={tab}
        className="mt-[18px] gap-6 px-5"
        items={[
          { value: "menu", label: "Menu", href: basePath },
          { value: "about", label: "About", href: `${basePath}?tab=about` },
          { value: "reviews", label: "Reviews", href: `${basePath}?tab=reviews` },
        ]}
      />

      <div className="flex flex-col gap-3 px-5 pt-4">
        {tab === "menu" ? (
          menu.length ? (
            <>
              {cart.otherKitchen ? (
                <p className="mx-1 text-xs text-muted">Your cart has food from {cart.otherKitchen}.</p>
              ) : null}
              <StorefrontMenu items={menu} cart={cart} />
            </>
          ) : (
            <EmptyState Icon={UtensilsCrossed} title="No dishes yet">
              {chef.name} hasn&apos;t added a menu yet. Check back soon.
            </EmptyState>
          )
        ) : tab === "about" ? (
          <About chef={chef} />
        ) : (
          <Reviews reviews={reviews ?? []} />
        )}
      </div>
    </main>
  );
}

function Fact({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex flex-col-reverse gap-0.5 ${className ?? ""}`}>
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="text-[15px] font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}

function About({ chef }: { chef: ChefDetails }) {
  const facts = [
    chef.kitchenName ? ["Kitchen", chef.kitchenName] : null,
    chef.yearsExperience !== null ? ["Experience", `${chef.yearsExperience} ${chef.yearsExperience === 1 ? "year" : "years"}`] : null,
    chef.prepMins ? ["Usual prep time", `${chef.prepMins} min`] : null,
    ["Delivers to", chef.serviceAreas.length ? chef.serviceAreas.join(", ") : chef.city],
  ].filter((f): f is [string, string] => f !== null);

  return (
    <>
      <Card padding="lg" className="flex flex-col gap-2">
        <SectionLabel as="h2" className="mx-0">About the chef</SectionLabel>
        <p className="text-sm leading-relaxed text-ink">
          {chef.bio?.trim() || `${chef.name} is a verified NutriChef home chef in ${chef.city}.`}
        </p>
      </Card>
      <Card padding="none">
        <dl className="divide-y divide-divider">
          {facts.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {chef.specialties.length ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Specialties">
          {chef.specialties.map((s) => (
            <Tag key={s} tone="neutral">{s}</Tag>
          ))}
        </div>
      ) : null}
      <p className="mx-1 flex items-start gap-2 text-xs text-muted">
        <ChefHat className="size-4 shrink-0 text-primary" aria-hidden />
        Every chef on NutriChef is reviewed and verified by our team before they can sell.
      </p>
    </>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

function Reviews({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) {
    return (
      <EmptyState Icon={MessageSquareText} title="No reviews yet">
        Reviews appear here after customers receive their orders.
      </EmptyState>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((r) => (
        <li key={r.id}>
          <Card padding="lg" className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="flex gap-0.5" role="img" aria-label={`${r.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`size-3.5 ${n <= r.rating ? "fill-[#f5b301] text-[#f5b301]" : "text-border"}`} aria-hidden />
                ))}
              </span>
              <span className="text-xs text-muted">{dateFormat.format(new Date(r.createdAt))}</span>
            </div>
            {r.comment ? <p className="text-sm leading-relaxed">{r.comment}</p> : null}
            <span className="text-[11px] font-semibold text-muted">Verified order</span>
          </Card>
        </li>
      ))}
    </ul>
  );
}
