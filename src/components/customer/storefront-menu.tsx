"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { setCartQuantity } from "@/lib/cart/actions";
import type { MenuItem, StorefrontCart } from "@/lib/marketplace/types";
import { Banner } from "@/components/ui/banner";
import { Button, IconButton } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { DishRow } from "./dish-row";

type Pending = { itemId: string; quantity: number; kitchenName: string };

/**
 * The storefront menu with add-to-cart. Quantities update on tap (optimistically) and are saved
 * by a Server Action, which re-checks the dish and keeps one kitchen per cart.
 */
export function StorefrontMenu({ items, cart }: { items: MenuItem[]; cart: StorefrontCart }) {
  const [quantities, setOptimistic] = useOptimistic(cart.quantities, (state, change: { id: string; qty: number }) => ({
    ...state,
    [change.id]: change.qty,
  }));
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  function update(itemId: string, quantity: number, startNewCart = false) {
    setError(null);
    startTransition(async () => {
      if (!cart.otherKitchen || startNewCart) setOptimistic({ id: itemId, qty: quantity });
      const result = await setCartQuantity({ menuItemId: itemId, quantity, startNewCart });
      if (result.ok) {
        setPending(null);
      } else if (result.reason === "other-kitchen") {
        setPending({ itemId, quantity, kitchenName: result.kitchenName });
      } else {
        setError(result.message);
      }
    });
  }

  const count = items.reduce((n, i) => n + (quantities[i.id] ?? 0), 0);
  const subtotal = items.reduce((n, i) => n + (quantities[i.id] ?? 0) * i.price, 0);
  const groups = groupByCategory(items);

  return (
    <>
      {pending ? (
        <Banner
          tone="attention"
          role="alert"
          title="Start a new cart?"
          className="mb-1"
        >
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
        <Banner tone="danger" role="alert" className="mb-1">
          {error}
        </Banner>
      ) : null}

      {groups.map(([category, list]) => (
        <section key={category ?? "all"} className="flex flex-col gap-3" aria-label={category ?? "Menu"}>
          {groups.length > 1 && category ? <h2 className="mx-1 mt-2 text-[15px] font-extrabold">{category}</h2> : null}
          {list.map((item) => {
            const qty = quantities[item.id] ?? 0;
            return (
              <DishRow
                key={item.id}
                item={item}
                action={
                  !item.available ? (
                    <span className="text-xs font-bold text-muted">Sold out</span>
                  ) : qty > 0 ? (
                    <QuantityStepper label={item.name} value={qty} max={20} onChange={(v) => update(item.id, v)} />
                  ) : (
                    <IconButton label={`Add ${item.name} to cart`} tone="primary" size="sm" onClick={() => update(item.id, 1)}>
                      <Plus className="size-5" aria-hidden />
                    </IconButton>
                  )
                }
              />
            );
          })}
        </section>
      ))}

      {count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md border-t border-border bg-card px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <Link
            href="/cart"
            className="flex min-h-14 items-center justify-between rounded-cta bg-primary px-[18px] text-[15px] font-bold text-white outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <span className="flex items-center gap-2.5">
              <span className="flex h-[26px] min-w-[26px] items-center justify-center rounded-lg bg-[#1e7350] px-1.5 text-[13px] tabular-nums">
                <span className="sr-only">Items: </span>
                {count}
              </span>
              View cart
            </span>
            <span className="tabular-nums">{formatNaira(subtotal)}</span>
          </Link>
        </div>
      ) : null}
    </>
  );
}

function groupByCategory(items: MenuItem[]): [string | null, MenuItem[]][] {
  const map = new Map<string | null, MenuItem[]>();
  for (const item of items) {
    const key = item.category?.trim() || null;
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map];
}
