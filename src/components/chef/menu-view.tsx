import Link from "next/link";
import { Plus, UtensilsCrossed } from "lucide-react";
import { dishFacts } from "@/lib/chef/core";
import type { Dish } from "@/lib/chef/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { ButtonLink } from "@/components/ui/button";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { FoodPhoto } from "@/components/customer/food-photo";
import { DishSwitch } from "./switches";

/** Chef · Menu: category filter, each dish with its on/off switch, and the photo + calories tip. */
export function MenuView({ dishes, category }: { dishes: Dish[]; category: string | null }) {
  const categories = [...new Set(dishes.map((d) => d.category).filter((c): c is string => Boolean(c)))].sort();
  const shown = category ? dishes.filter((d) => d.category === category) : dishes;
  const missingFacts = dishes.some((d) => !d.calories || !d.image_url);

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <header className="flex items-center gap-3">
        <h1 className="flex-1 text-[26px] font-extrabold tracking-[-0.02em] text-ink">Menu</h1>
        <ButtonLink href="/chef/menu/new" icon={<Plus className="size-4" aria-hidden />}>
          Add dish
        </ButtonLink>
      </header>

      {dishes.length ? (
        <>
          {categories.length ? (
            <ChipRow label="Filter by category">
              <ChipLink href="/chef/menu" selected={!category} selectedTone="dark">
                All · {dishes.length}
              </ChipLink>
              {categories.map((c) => (
                <ChipLink key={c} href={`/chef/menu?category=${encodeURIComponent(c)}`} selected={category === c} selectedTone="dark">
                  {c}
                </ChipLink>
              ))}
            </ChipRow>
          ) : null}
          <ul className="flex flex-col gap-2.5" aria-label="Dishes">
            {shown.map((d) => (
              <li
                key={d.id}
                className={cn("flex items-center gap-3 rounded-card-lg border border-border p-3", d.is_available ? "bg-card" : "bg-[#fbfaf7]")}
              >
                <FoodPhoto src={d.image_url} alt="" seed={d.id} sizes="64px" className={cn("size-16 shrink-0 rounded-[12px]", !d.is_available && "opacity-60")} />
                <Link href={`/chef/menu/${d.id}`} className="min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <span className={cn("block truncate text-[15px] font-bold", d.is_available ? "text-ink" : "text-muted")}>{d.name}</span>
                  {d.is_available ? (
                    <span className="block truncate text-xs text-muted">
                      {[formatNaira(d.price), ...dishFacts(d), d.stock_quantity !== null ? `${d.stock_quantity} left` : null].filter(Boolean).join(" · ")}
                    </span>
                  ) : (
                    <span className="block text-xs font-bold text-danger">Sold out today</span>
                  )}
                </Link>
                <DishSwitch dishId={d.id} name={d.name} available={d.is_available} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          Icon={UtensilsCrossed}
          title="Add your first dish"
          actions={
            <ButtonLink href="/chef/menu/new" block>
              Add dish
            </ButtonLink>
          }
        >
          Customers order from your menu. Start with the dishes you cook best.
        </EmptyState>
      )}

      {missingFacts || !dishes.length ? (
        <Banner tone="tip">Dishes with calories and a clear photo get more orders. Add them to every item.</Banner>
      ) : null}
    </main>
  );
}
