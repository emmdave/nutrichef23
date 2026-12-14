import Link from "next/link";
import { CupSoda, Plus, Sparkles, Sprout } from "lucide-react";
import { formatAmount } from "@/lib/fruit-and-blend/core";
import type { Ingredient, Product, VendorShop } from "@/lib/vendor/server";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list";
import { SegmentedControl } from "@/components/ui/tabs";
import { ProductSwitch, StockRow } from "./controls";

export type ProductsTab = "ingredients" | "blends";

/** Vendor · Products & stock: Ingredients (stock − / + and bars) and Blends & bowls. */
export function VendorProductsView({
  shop,
  tab,
  ingredients,
  products,
}: {
  shop: VendorShop;
  tab: ProductsTab;
  ingredients: Ingredient[];
  products: Product[];
}) {
  const hiddenBy = new Map<string, number>();
  for (const p of products) if (p.short) for (const r of p.recipe) hiddenBy.set(r.ingredientId, (hiddenBy.get(r.ingredientId) ?? 0) + 1);

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
      <header className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 text-[22px] font-extrabold tracking-[-0.02em] text-ink">Products &amp; stock</h1>
        <ButtonLink
          size="md"
          href={tab === "ingredients" ? "/vendor/products/ingredients/new" : "/vendor/products/new"}
          icon={<Plus className="size-4" aria-hidden />}
        >
          {tab === "ingredients" ? "Add ingredient" : "Add product"}
        </ButtonLink>
      </header>

      <SegmentedControl
        label="Products and stock"
        value={tab}
        items={[
          { value: "ingredients", label: "Ingredients", href: "/vendor/products" },
          { value: "blends", label: "Blends & bowls", href: "/vendor/products?tab=blends" },
        ]}
      />

      {tab === "ingredients" ? (
        ingredients.length ? (
          <>
            <ul aria-label="Ingredients" className="flex flex-col divide-y divide-border rounded-card-lg border border-border bg-card">
              {ingredients.map((i) => (
                <li key={i.id}>
                  <StockRow
                    id={i.id}
                    name={i.name}
                    unit={i.unit}
                    stock={i.stock}
                    lowAt={i.lowAt}
                    fullAt={i.fullAt}
                    step={i.portion < 1 ? i.portion : 1}
                    hiddenBlends={hiddenBy.get(i.id) ?? 0}
                  />
                </li>
              ))}
            </ul>
            <p className="px-1 text-[13px] text-muted">
              When an ingredient runs out, every blend that uses it is hidden from customers automatically and comes back when you restock.
            </p>
          </>
        ) : (
          <EmptyState
            Icon={Sprout}
            title="Add your ingredients"
            actions={
              <ButtonLink href="/vendor/products/ingredients/new" block>
                Add ingredient
              </ButtonLink>
            }
          >
            Add the fruit, milk and extras you blend with and how much you have. Orders take from your stock automatically.
          </EmptyState>
        )
      ) : (
        <>
          <ListGroup label="Build your own">
            <ListRow
              href="/vendor/products/build-your-own"
              leading={
                <span aria-hidden className="flex size-10 items-center justify-center rounded-[12px] bg-orange-soft text-orange">
                  <Sparkles className="size-5" />
                </span>
              }
              title="Build your own blend"
              subtitle={
                shop.customBlendPrice === null
                  ? "Off. Customers can only order your products."
                  : `From ${formatNaira(shop.customBlendPrice)} · ${ingredients.filter((i) => i.inBuildYourOwn).length} ingredients to pick from`
              }
              trailing={shop.customBlendPrice === null ? "Off" : "On"}
            />
          </ListGroup>

          {products.length ? (
            <ul className="flex flex-col gap-2.5" aria-label="Blends and bowls">
              {products.map((p) => (
                <li key={p.id} className={cn("flex items-center gap-3 rounded-card-lg border border-border p-3.5", p.isAvailable && !p.short ? "bg-card" : "bg-[#fbfaf7]")}>
                  <Link href={`/vendor/products/${p.id}`} className="min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className={cn("block truncate text-[15px] font-bold", p.isAvailable && !p.short ? "text-ink" : "text-muted")}>{p.name}</span>
                    {!p.isAvailable ? (
                      <span className="block text-xs font-bold text-danger">Sold out today</span>
                    ) : p.short ? (
                      <span className="block text-xs font-bold text-danger">Hidden · an ingredient ran out</span>
                    ) : (
                      <span className="block truncate text-xs text-muted">
                        {[formatNaira(p.price), p.category, p.calories ? `${p.calories} kcal` : null].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    <span className="block truncate text-xs text-muted">
                      {p.recipe.length ? p.recipe.map((r) => `${r.name} ${formatAmount(r.amount)}`).join(", ") : "No ingredients linked, so stock won't hide it"}
                    </span>
                  </Link>
                  <ProductSwitch productId={p.id} name={p.name} available={p.isAvailable} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              Icon={CupSoda}
              title="Add your first blend"
              actions={
                <ButtonLink href="/vendor/products/new" block>
                  Add product
                </ButtonLink>
              }
            >
              Smoothies, juices and fruit bowls you sell every day. Link their ingredients so they hide when one runs out.
            </EmptyState>
          )}
        </>
      )}
    </main>
  );
}
