import type { ReactNode } from "react";
import { formatKcal, formatNaira } from "@/lib/format";
import type { MenuItem } from "@/lib/marketplace/types";
import { Tag } from "@/components/ui/badge";
import { FoodPhoto } from "./food-photo";

/**
 * A dish card: photo, name, description, price and calories, with an action on the right
 * (the add button on a storefront, nothing on Explore). `byline` shows the chef on Explore.
 */
export function DishRow({ item, action, byline }: { item: MenuItem; action?: ReactNode; byline?: ReactNode }) {
  return (
    <div id={`dish-${item.id}`} className="flex scroll-mt-24 gap-3 rounded-card-lg border border-border bg-card p-3">
      <FoodPhoto
        src={item.imageUrl}
        alt=""
        seed={item.id}
        sizes="84px"
        className={`size-[84px] shrink-0 rounded-[14px] ${item.available ? "" : "opacity-50"}`}
        iconClassName="size-5"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-sm font-bold text-ink">{item.name}</span>
        {byline}
        {item.description ? <span className="line-clamp-2 text-xs leading-[1.4] text-muted">{item.description}</span> : null}
        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <span className="text-sm font-extrabold tabular-nums">{formatNaira(item.price)}</span>
            {item.calories ? <Tag>{formatKcal(item.calories)}</Tag> : null}
          </span>
          {action}
        </div>
      </div>
    </div>
  );
}
