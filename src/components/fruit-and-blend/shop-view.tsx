"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Blend, Plus } from "lucide-react";
import { formatKcal, formatNaira } from "@/lib/format";
import { setCartQuantity } from "@/lib/cart/actions";
import type { Shop, ShopProduct } from "@/lib/fruit-and-blend/queries";
import type { StorefrontCart } from "@/lib/marketplace/types";
import { FoodPhoto } from "@/components/customer/food-photo";
import { Banner } from "@/components/ui/banner";
import { Button, IconButton } from "@/components/ui/button";
import { Chip, ChipRow } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { TopBar } from "@/components/ui/top-bar";

// Pastel tints from the canvas for products without a photo.
const TINTS = ["bg-[#fbe3c4]", "bg-[#f7d4d4]", "bg-[#fde8b8]", "bg-[#dfeccd]"];

type Pending = { itemId: string; quantity: number; kitchenName: string };

/**
 * Fruit & Blend · Shop (customer): the "build your own" card, category chips and the product grid
 * with add to cart. Quantities update on tap and are saved by a Server Action, which re-checks the
 * product and keeps one kitchen per cart.
 */
export function ShopView({ data, cart }: { data: Shop; cart: StorefrontCart }) {
  const { shop, products, builder } = data;
  const [quantities, setOptimistic] = useOptimistic(cart.quantities, (state, change: { id: string; qty: number }) => ({
    ...state,
    [change.id]: change.qty,
  }));
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category?.trim()).filter((c): c is string => Boolean(c)))], [products]);
  const [category, setCategory] = useState<string | null>(null);
  const shown = category ? products.filter((p) => p.category?.trim() === category) : products;

  function update(itemId: string, quantity: number, startNewCart = false) {
    setError(null);
    startTransition(async () => {
      if (!cart.otherKitchen || startNewCart) setOptimistic({ id: itemId, qty: quantity });
      const result = await setCartQuantity({ menuItemId: itemId, quantity, startNewCart });
      if (result.ok) setPending(null);
      else if (result.reason === "other-kitchen") setPending({ itemId, quantity, kitchenName: result.kitchenName });
      else setError(result.message);
    });
  }

  const count = products.reduce((n, p) => n + (quantities[p.id] ?? 0), 0) + (cart.extra?.count ?? 0);
  const subtotal = products.reduce((n, p) => n + (quantities[p.id] ?? 0) * p.price, 0) + (cart.extra?.subtotal ?? 0);

  return (
    <main className="flex flex-1 flex-col pb-32">
      <TopBar backHref="/fruit-and-blend" title={shop.name} subtitle={shop.tagline || undefined} />
      <div className="flex flex-col gap-4 px-5">
        {!shop.isOpen ? (
          <Banner tone="info" title="Closed right now.">
            You can still order and schedule it for later at checkout.
          </Banner>
        ) : null}

        {builder ? (
          <section aria-labelledby="byo" className="flex items-center gap-3 rounded-card-lg bg-orange-soft p-5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold tracking-[0.08em] text-attention-ink uppercase">Build your own</p>
              <h2 id="byo" className="mt-1 text-xl font-extrabold tracking-[-0.01em] text-[#3b2410]">
                Make your blend
              </h2>
              <p className="mt-1 text-[13px] text-[#6b4a2a]">Pick a base, up to 4 fruits and a boost. Calories update as you go.</p>
              <Link
                href={`/fruit-and-blend/${shop.id}/blend`}
                className="mt-3 inline-flex min-h-11 items-center rounded-full bg-[#3b2410] px-4 text-sm font-bold text-white outline-none hover:bg-[#3b2410]/90 focus-visible:ring-2 focus-visible:ring-[#3b2410] focus-visible:ring-offset-2"
              >
                Start blending
              </Link>
            </div>
            <BlendCup />
          </section>
        ) : null}

        {pending ? (
          <Banner tone="attention" role="alert" title="Start a new cart?">
            Your cart has food from {pending.kitchenName}. One order comes from one kitchen.
            <span className="mt-2.5 flex gap-2">
              <Button size="sm" onClick={() => update(pending.itemId, pending.quantity, true)}>
                Start new cart
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setPending(null)}>
                Keep my cart
              </Button>
            </span>
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}

        {categories.length > 1 ? (
          <ChipRow label="Product categories">
            <Chip selected={category === null} selectedTone="dark" onClick={() => setCategory(null)} aria-pressed={category === null}>
              Popular
            </Chip>
            {categories.map((c) => (
              <Chip key={c} selected={category === c} selectedTone="dark" onClick={() => setCategory(c)} aria-pressed={category === c}>
                {c}
              </Chip>
            ))}
          </ChipRow>
        ) : null}

        {shown.length ? (
          <ul className="grid grid-cols-2 gap-3" aria-label={category ?? "Products"}>
            {shown.map((p, i) => (
              <li key={p.id}>
                <ProductCard product={p} tint={TINTS[i % TINTS.length]} quantity={quantities[p.id] ?? 0} onChange={(q) => update(p.id, q)} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState Icon={Blend} title="Nothing on the menu yet">
            {builder ? "You can still make your own blend above." : "This shop is still adding its blends. Check back soon."}
          </EmptyState>
        )}
      </div>

      {count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md border-t border-border bg-card px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <Link
            href="/cart"
            className="flex min-h-14 items-center justify-between rounded-cta bg-primary px-[18px] text-[15px] font-bold text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <span>
              View cart · {count} {count === 1 ? "item" : "items"}
            </span>
            <span className="tabular-nums">{formatNaira(subtotal)}</span>
          </Link>
        </div>
      ) : null}
    </main>
  );
}

function ProductCard({ product, tint, quantity, onChange }: { product: ShopProduct; tint: string; quantity: number; onChange: (q: number) => void }) {
  const about = product.description || product.ingredientsText;
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card-lg border border-border bg-card" aria-label={product.name}>
      <FoodPhoto src={product.imageUrl} alt="" seed={product.id} sizes="180px" tint={tint} className="h-[104px]" />
      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <h3 className="text-[15px] leading-tight font-bold text-ink">{product.name}</h3>
        {about ? <p className="line-clamp-2 text-xs text-muted">{about}</p> : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <span className="min-w-0">
            <span className="block text-[15px] font-extrabold text-ink tabular-nums">{formatNaira(product.price)}</span>
            {product.calories !== null ? <span className="block text-xs font-bold text-primary">{formatKcal(product.calories)}</span> : null}
          </span>
          {!product.available ? (
            <span className="text-xs font-bold text-muted">Sold out</span>
          ) : quantity > 0 ? (
            <QuantityStepper label={product.name} value={quantity} max={20} onChange={onChange} className="gap-1.5" />
          ) : (
            <IconButton label={`Add ${product.name} to cart`} tone="primary" size="sm" onClick={() => onChange(1)}>
              <Plus className="size-5" aria-hidden />
            </IconButton>
          )}
        </div>
      </div>
    </article>
  );
}

/** The cup from the canvas, drawn in CSS. */
function BlendCup() {
  return (
    <span aria-hidden className="relative h-[110px] w-[84px] shrink-0">
      <span className="absolute top-0 left-[58px] h-6 w-1.5 rotate-12 rounded-full bg-primary" />
      <span className="absolute top-[18px] left-0 h-[92px] w-[84px] overflow-hidden rounded-t-[14px] rounded-b-[22px] bg-[#f59e0b]">
        <span className="block h-7 bg-[#fbbf24]" />
      </span>
    </span>
  );
}
