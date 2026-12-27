"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import { adjustStock, setProductAvailable, setShopOpen } from "@/lib/vendor/actions";
import { formatAmount, stockLine, stockPercent } from "@/lib/fruit-and-blend/core";
import { cn } from "@/lib/cn";
import { Switch } from "@/components/ui/controls";
import { ProgressBar } from "@/components/ui/progress";

/** "Open" / "Closed" pill in the Today header (canvas: Vendor · Today). A switch underneath. */
export function ShopOpenPill({ open }: { open: boolean }) {
  const [shown, setShown] = useOptimistic(open);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label={shown ? "Shop open for orders. Tap to close." : "Shop closed. Tap to open for orders."}
        onClick={() =>
          start(async () => {
            setError(null);
            setShown(!shown);
            const result = await setShopOpen(!shown);
            if (!result.ok) setError(result.message);
          })
        }
        className={cn(
          "inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          shown ? "bg-success-soft text-success-ink" : "border border-border bg-card text-muted",
        )}
      >
        <span aria-hidden className={cn("size-2 rounded-full", shown ? "bg-[#22a35a]" : "bg-muted/60")} />
        {shown ? "Open" : "Closed"}
      </button>
      {error ? (
        <p role="alert" className="max-w-40 text-right text-[11px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * One ingredient on Products & stock: name, level line, − / + and the bar. The buttons change the
 * stock by one portion-sized step (1, or the portion if it is a fraction) and never overwrite what
 * an order just took, because the database adds or subtracts.
 */
export function StockRow({
  id,
  name,
  unit,
  stock,
  lowAt,
  fullAt,
  step,
  hiddenBlends,
}: {
  id: string;
  name: string;
  unit: string;
  stock: number;
  lowAt: number;
  fullAt: number;
  step: number;
  hiddenBlends: number;
}) {
  const [shown, setShown] = useOptimistic(stock);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const line = stockLine(shown, unit, lowAt, hiddenBlends);
  const out = line.level === "out";

  function change(delta: number) {
    start(async () => {
      setError(null);
      setShown(Math.max(0, Math.round((shown + delta) * 100) / 100));
      const result = await adjustStock(id, delta);
      if (!result.ok) setError(result.message);
    });
  }

  const box =
    "flex size-[34px] items-center justify-center rounded-[10px] border border-border bg-card text-ink outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40";
  return (
    <div className="flex flex-col gap-2 px-3.5 py-3">
      <div className="flex items-center gap-3">
        <Link href={`/vendor/products/ingredients/${id}`} className="min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className={cn("block truncate text-[15px] font-bold", out ? "text-muted" : "text-ink")}>{name}</span>
          <span
            aria-live="polite"
            className={cn("block truncate text-xs", line.level === "ok" ? "text-muted" : "font-bold text-danger")}
          >
            {line.text}
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2" aria-busy={pending}>
          {shown > 0 ? (
            <button type="button" className={box} onClick={() => change(-Math.min(step, shown))} aria-label={`Use ${formatAmount(Math.min(step, shown))} ${unit} of ${name}`}>
              <Minus className="size-3.5" aria-hidden />
            </button>
          ) : null}
          <button type="button" className={box} onClick={() => change(step)} aria-label={`Add ${formatAmount(step)} ${unit} of ${name}`}>
            <Plus className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
      <ProgressBar
        value={stockPercent(shown, fullAt)}
        label={`${name} stock`}
        tone={line.level === "out" ? "danger" : line.level === "low" ? "orange" : "primary"}
      />
      {error ? (
        <p role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Availability switch on a product row. */
export function ProductSwitch({ productId, name, available }: { productId: string; name: string; available: boolean }) {
  const [shown, setShown] = useOptimistic(available);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <Switch
        hideLabel
        label={`${name} available today`}
        checked={shown}
        onChange={(e) => {
          const next = e.currentTarget.checked;
          start(async () => {
            setError(null);
            setShown(next);
            const result = await setProductAvailable(productId, next);
            if (!result.ok) setError(result.message);
          });
        }}
      />
      {error ? (
        <p role="alert" className="max-w-32 text-right text-[11px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
