import { RoleScreen } from "@/components/auth/role-screen";
import { ExploreView, type ExploreTab } from "@/components/customer/explore-view";
import { cleanSearch, firstParam } from "@/lib/marketplace/format";
import { listChefs, listCuisines, searchDishes } from "@/lib/marketplace/queries";

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <RoleScreen role="customer">
      <ExploreBody searchParams={searchParams} />
    </RoleScreen>
  );
}

async function ExploreBody({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  const params = await searchParams;
  const tabParam = firstParam(params.tab);
  const q = cleanSearch(firstParam(params.q));
  const cuisineParam = cleanSearch(firstParam(params.cuisine)) || undefined;
  let tab: ExploreTab = tabParam === "dishes" ? "dishes" : "chefs";

  // A search from Home has no tab: show chefs, or dishes when only dishes match ("jollof").
  if (!tabParam && q && !cuisineParam) {
    const [chefs, dishes] = await Promise.all([listChefs({ q }), searchDishes({ q })]);
    if (!chefs.length && dishes.length) tab = "dishes";
    else return <ExploreView tab="chefs" q={q} cuisines={await listCuisines()} chefs={chefs} dishes={[]} />;
    return <ExploreView tab={tab} q={q} cuisines={[]} chefs={[]} dishes={dishes} />;
  }

  if (tab === "dishes") {
    const dishes = await searchDishes({ q });
    return <ExploreView tab={tab} q={q} cuisines={[]} chefs={[]} dishes={dishes} />;
  }
  const [chefs, cuisines] = await Promise.all([listChefs({ q, cuisine: cuisineParam }), listCuisines()]);
  return <ExploreView tab={tab} q={q} cuisine={cuisineParam} cuisines={cuisines} chefs={chefs} dishes={[]} />;
}
