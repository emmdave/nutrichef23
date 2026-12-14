import Link from "next/link";
import { Blend, Clock } from "lucide-react";
import type { ShopSummary } from "@/lib/fruit-and-blend/queries";
import { RatingLabel } from "@/components/customer/chef-card";
import { FoodPhoto } from "@/components/customer/food-photo";
import { EmptyState } from "@/components/ui/empty-state";

export function shopHref(id: string) {
  return `/fruit-and-blend/${id}`;
}

/** Fruit & Blend tab: verified juice and smoothie shops, open ones first. */
export function ShopsView({ shops }: { shops: ShopSummary[] }) {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <header>
        <p className="text-sm font-medium text-muted">Fresh juice · smoothies · fruit bowls</p>
        <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-ink">Fruit &amp; Blend</h1>
      </header>
      {shops.length ? (
        <ul className="flex flex-col gap-3">
          {shops.map((s) => (
            <li key={s.id}>
              <ShopRow shop={s} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState Icon={Blend} title="No shops near you yet">
          Fruit & Blend shops show here once they&apos;re verified. Check back soon.
        </EmptyState>
      )}
    </main>
  );
}

export function ShopRow({ shop }: { shop: ShopSummary }) {
  return (
    <Link
      href={shopHref(shop.id)}
      className="flex gap-3 rounded-card-lg border border-border bg-card p-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
    >
      <FoodPhoto src={shop.imageUrl} alt="" seed={shop.id} sizes="72px" className="size-[72px] shrink-0 rounded-[14px]" iconClassName="size-5" />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-bold text-ink">{shop.name}</span>
          <RatingLabel rating={shop.rating} />
        </div>
        {shop.tagline ? <span className="truncate text-xs text-muted">{shop.tagline}</span> : null}
        <span className="flex items-center gap-2 text-xs text-muted">
          {shop.isOpen ? <span className="font-bold text-primary">Open</span> : <span>Closed now</span>}
          {shop.etaMins ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              {shop.etaMins} min
            </span>
          ) : null}
          {shop.buildYourOwn ? <span>Build your own</span> : null}
        </span>
      </div>
    </Link>
  );
}
