import Link from "next/link";
import { ChefHat, SearchX, UtensilsCrossed } from "lucide-react";
import type { ChefSummary, DishResult } from "@/lib/marketplace/types";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/tabs";
import { ButtonLink } from "@/components/ui/button";
import { ChefRow, chefHref } from "./chef-card";
import { DishRow } from "./dish-row";

export type ExploreTab = "chefs" | "dishes";

export function exploreHref({ tab, q, cuisine }: { tab: ExploreTab; q?: string; cuisine?: string }) {
  const params = new URLSearchParams();
  if (tab !== "chefs") params.set("tab", tab);
  if (q) params.set("q", q);
  if (cuisine && tab === "chefs") params.set("cuisine", cuisine);
  const s = params.toString();
  return s ? `/explore?${s}` : "/explore";
}

/** Explore: search verified chefs and their dishes. No canvas screen; built from Home's parts. */
export function ExploreView({
  tab,
  q,
  cuisine,
  cuisines,
  chefs,
  dishes,
}: {
  tab: ExploreTab;
  q: string;
  cuisine?: string;
  cuisines: string[];
  chefs: ChefSummary[];
  dishes: DishResult[];
}) {
  const filtered = Boolean(q || cuisine);
  return (
    <main className="flex flex-1 flex-col pb-8">
      <PageHeader title="Explore">Home-cooked food from verified Lagos chefs.</PageHeader>
      <div className="flex flex-col gap-4 px-5">
        <form action="/explore" role="search">
          {tab !== "chefs" ? <input type="hidden" name="tab" value={tab} /> : null}
          <SearchField
            label={tab === "chefs" ? "Search chefs or cuisines" : "Search dishes"}
            name="q"
            defaultValue={q}
            placeholder={tab === "chefs" ? "Search chefs or cuisines" : "Search dishes, e.g. jollof"}
            enterKeyHint="search"
          />
        </form>

        <SegmentedControl
          label="Show"
          value={tab}
          items={[
            { value: "chefs", label: "Chefs", href: exploreHref({ tab: "chefs", q }) },
            { value: "dishes", label: "Dishes", href: exploreHref({ tab: "dishes", q }) },
          ]}
        />

        {tab === "chefs" && cuisines.length > 1 ? (
          <ChipRow label="Cuisine">
            <ChipLink href={exploreHref({ tab, q })} selected={!cuisine} selectedTone="dark">
              All
            </ChipLink>
            {cuisines.map((c) => (
              <ChipLink key={c} href={exploreHref({ tab, q, cuisine: c })} selected={cuisine?.toLowerCase() === c.toLowerCase()} selectedTone="dark">
                {c}
              </ChipLink>
            ))}
          </ChipRow>
        ) : null}

        {tab === "chefs" ? (
          chefs.length ? (
            <ul className="flex flex-col gap-3" aria-label="Chefs">
              {chefs.map((chef) => (
                <li key={chef.id}>
                  <ChefRow chef={chef} />
                </li>
              ))}
            </ul>
          ) : (
            <NoResults filtered={filtered} what="chefs" Icon={ChefHat} />
          )
        ) : dishes.length ? (
          <ul className="flex flex-col gap-3" aria-label="Dishes">
            {dishes.map((dish) => (
              <li key={dish.id}>
                <DishRow
                  item={dish}
                  byline={
                    <Link href={`${chefHref(dish.chefId)}#dish-${dish.id}`} className="w-fit text-xs font-bold text-primary hover:underline">
                      {dish.chefName}
                    </Link>
                  }
                  action={
                    <ButtonLink href={`${chefHref(dish.chefId)}#dish-${dish.id}`} variant="secondary" size="sm" aria-label={`Order ${dish.name} from ${dish.chefName}`}>
                      Order
                    </ButtonLink>
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <NoResults filtered={filtered} what="dishes" Icon={UtensilsCrossed} />
        )}
      </div>
    </main>
  );
}

function NoResults({ filtered, what, Icon }: { filtered: boolean; what: "chefs" | "dishes"; Icon: typeof ChefHat }) {
  return filtered ? (
    <EmptyState
      Icon={SearchX}
      title={`No ${what} match your search`}
      actions={
        <ButtonLink href={exploreHref({ tab: what })} variant="secondary" block>
          Clear search
        </ButtonLink>
      }
    >
      Try another name or cuisine.
    </EmptyState>
  ) : (
    <EmptyState Icon={Icon} title={what === "chefs" ? "Chefs are on their way" : "No dishes yet"}>
      {what === "chefs"
        ? "Our first verified chefs appear here as soon as they're approved."
        : "Dishes appear here once verified chefs add their menus."}
    </EmptyState>
  );
}
