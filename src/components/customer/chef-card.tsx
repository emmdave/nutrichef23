import Link from "next/link";
import { Clock, Star } from "lucide-react";
import { formatNaira } from "@/lib/format";
import type { ChefSummary } from "@/lib/marketplace/types";
import { Badge } from "@/components/ui/badge";
import { FoodPhoto } from "./food-photo";

export function chefHref(id: string) {
  return `/chefs/${id}`;
}

/** Star + "4.9", or "New" when the chef has no ratings yet. */
export function RatingLabel({ rating, className }: { rating: string | null; className?: string }) {
  return rating ? (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-bold ${className ?? ""}`}>
      <Star className="size-3.5 fill-[#f5b301] text-[#f5b301]" aria-hidden />
      <span className="sr-only">Rated </span>
      {rating}
    </span>
  ) : (
    <span className={`shrink-0 text-xs font-bold text-primary ${className ?? ""}`}>New</span>
  );
}

/** Home's "Top chefs near you" card: photo, Open badge, name, rating, cuisine, time and fee. */
export function ChefCard({ chef, deliveryFrom, priority = false }: { chef: ChefSummary; deliveryFrom: number | null; priority?: boolean }) {
  return (
    <Link
      href={chefHref(chef.id)}
      className="flex w-[250px] shrink-0 flex-col overflow-hidden rounded-[20px] border border-border bg-card outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="relative">
        <FoodPhoto src={chef.imageUrl} alt="" seed={chef.id} sizes="250px" priority={priority} className="h-[120px]" />
        {chef.isOpen ? (
          <Badge tone="success" dot className="absolute top-2.5 left-2.5 bg-card text-primary [&>span:first-child]:bg-[#16a34a]">
            Open
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5 px-3.5 pt-3 pb-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-bold text-ink">{chef.name}</span>
          <RatingLabel rating={chef.rating} />
        </div>
        {chef.cuisine ? <span className="truncate text-xs text-muted">{chef.cuisine}</span> : null}
        <span className="flex gap-3 text-xs whitespace-nowrap text-muted">
          {chef.etaMins ? <span>{chef.etaMins} min</span> : null}
          {deliveryFrom !== null ? <span>{formatNaira(deliveryFrom)} delivery</span> : null}
        </span>
      </div>
    </Link>
  );
}

/** Explore list row: small photo left, details right. */
export function ChefRow({ chef }: { chef: ChefSummary }) {
  return (
    <Link
      href={chefHref(chef.id)}
      className="flex gap-3 rounded-card-lg border border-border bg-card p-3 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
    >
      <FoodPhoto src={chef.imageUrl} alt="" seed={chef.id} sizes="72px" className="size-[72px] shrink-0 rounded-[14px]" iconClassName="size-5" />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[15px] font-bold text-ink">{chef.name}</span>
          <RatingLabel rating={chef.rating} />
        </div>
        <span className="truncate text-xs text-muted">{[chef.cuisine, chef.area].filter(Boolean).join(" · ")}</span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {chef.isOpen ? (
            <span className="font-bold text-primary">Open</span>
          ) : (
            <span>Closed now</span>
          )}
          {chef.etaMins ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              {chef.etaMins} min
            </span>
          ) : null}
        </span>
      </div>
    </Link>
  );
}
