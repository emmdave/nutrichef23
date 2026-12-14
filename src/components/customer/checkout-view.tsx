"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Lock, MapPin, Plus } from "lucide-react";
import { formatKcal, formatNaira } from "@/lib/format";
import { setCartQuantity } from "@/lib/cart/actions";
import { placeOrder } from "@/lib/checkout/actions";
import { orderTotals } from "@/lib/checkout/core";
import type { CheckoutData } from "@/lib/checkout/server";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ChoiceCard } from "@/components/ui/controls";
import { TextAreaField, TextField } from "@/components/ui/field";
import { IconTile } from "@/components/ui/list";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { TopBar, BottomActionBar } from "@/components/ui/top-bar";

/**
 * Checkout (canvas: "Checkout"): address, the order with quantity steppers, delivery time,
 * payment method, totals and the pay button. Quantities save as they change; the order itself is
 * priced and created by the database when the customer taps the button.
 */
export function CheckoutView({
  data,
  checkoutReference,
  schedule,
}: {
  data: CheckoutData;
  checkoutReference: string;
  /** Earliest and latest times for "Schedule for later", as datetime-local values in Lagos time. */
  schedule: { min: string; max: string };
}) {
  const { cart, kitchen, address, delivery, serviceRule, payments } = data;
  const [quantities, setOptimistic] = useOptimistic(
    Object.fromEntries(cart.lines.map((l) => [l.key, l.quantity])) as Record<string, number>,
    (state, change: { id: string; qty: number }) => ({ ...state, [change.id]: change.qty }),
  );
  const [saving, startSaving] = useTransition();
  const [placing, startPlacing] = useTransition();
  const [when, setWhen] = useState<"now" | "later">(kitchen && !kitchen.isOpen ? "later" : "now");
  const [scheduledLocal, setScheduledLocal] = useState(schedule.min);
  const [method, setMethod] = useState<"card" | "bank_transfer">("card");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const lines = cart.lines.map((l) => ({ ...l, quantity: quantities[l.key] ?? l.quantity })).filter((l) => l.quantity > 0);
  const shown = orderTotals(lines, delivery?.fee ?? 0, serviceRule);

  function changeQuantity(id: string, qty: number) {
    setError(null);
    startSaving(async () => {
      setOptimistic({ id, qty });
      const result = await setCartQuantity(id.startsWith("blend:") ? { lineKey: id, quantity: qty } : { menuItemId: id, quantity: qty });
      if (!result.ok) setError(result.reason === "other-kitchen" ? "Your cart has food from another kitchen." : result.message);
    });
  }

  const overStock = lines.find((l) => l.stock !== null && l.quantity > l.stock);
  const blocker = data.ordersPaused
    ? "NutriChef isn't taking new orders right now. Please try again a little later."
    : !payments.available
      ? payments.reason
      : !address
        ? null // the address card asks for one
        : delivery?.tooFar
          ? "This address is too far from the kitchen for delivery. Choose another address."
          : overStock
            ? `Only ${overStock.stock} ${overStock.name} left. Lower the quantity to continue.`
            : null;
  const closedNow = Boolean(kitchen && !kitchen.isOpen && when === "now");
  const canPlace = Boolean(address && delivery && !blocker && !closedNow && lines.length && !saving);

  function submit() {
    if (!address || !canPlace) return;
    setError(null);
    startPlacing(async () => {
      const result = await placeOrder({
        checkoutReference,
        addressId: address.id,
        paymentMethod: method,
        scheduledLocal: when === "later" ? scheduledLocal : null,
        note,
        expectedTotal: data.totals.total,
      });
      // Success redirects to the order; only failures come back.
      if (result && !result.ok) setError(result.message);
    });
  }

  const isTest = payments.available && payments.isTest;
  const label = isTest ? `Place test order · ${formatNaira(shown.total)}` : `Pay ${formatNaira(shown.total)}`;

  return (
    <main className="flex flex-1 flex-col pb-36">
      <TopBar title="Checkout" backHref={kitchen ? (kitchen.type === "chef" ? `/chefs/${kitchen.id}` : `/fruit-and-blend/${kitchen.id}`) : "/"} />

      <div className="flex flex-col gap-3 px-5">
        {address ? (
          <Card className="flex items-center gap-3">
            <IconTile size="lg">
              <MapPin />
            </IconTile>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-ink">{address.label || "Delivery address"}</p>
              <p className="line-clamp-2 text-xs text-muted">{[address.fullAddress, address.city].filter(Boolean).join(", ")}</p>
            </div>
            <Link href="/cart/address" className="rounded-sm text-[13px] font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
              Change<span className="sr-only"> delivery address</span>
            </Link>
          </Card>
        ) : (
          <Link
            href="/cart/address"
            className="flex items-center gap-3 rounded-card-lg border-[1.5px] border-dashed border-primary/50 bg-card p-3.5 outline-none hover:bg-mint/40 focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconTile size="lg">
              <Plus />
            </IconTile>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-ink">Add a delivery address</span>
              <span className="block text-xs text-muted">Where should the rider bring your food?</span>
            </span>
          </Link>
        )}

        <Card as="section" aria-labelledby="your-order" className="flex flex-col gap-3">
          <SectionLabel as="h2" className="mx-0">
            <span id="your-order">Your order{kitchen ? ` · ${kitchen.name}` : ""}</span>
          </SectionLabel>
          <ul className="flex flex-col gap-3">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-ink">{l.name}</p>
                  {l.detail ? <p className="line-clamp-2 text-xs text-muted">{l.detail}</p> : null}
                  <p className="text-xs text-muted">
                    {formatNaira(l.price)}
                    {l.calories !== null ? ` · ${formatKcal(l.calories)}` : ""}
                  </p>
                </div>
                <QuantityStepper
                  label={l.name}
                  value={l.quantity}
                  max={Math.min(20, l.stock ?? 20)}
                  onChange={(v) => changeQuantity(l.key, v)}
                />
              </li>
            ))}
          </ul>
          <TextAreaField
            label="Note for the kitchen (optional)"
            hint="Allergies, less pepper, no onions…"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Card>

        <Card as="section" aria-labelledby="delivery-time" className="flex flex-col gap-3">
          <SectionLabel as="h2" className="mx-0">
            <span id="delivery-time">Delivery time</span>
          </SectionLabel>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-labelledby="delivery-time">
            <TimeOption
              selected={when === "now"}
              disabled={Boolean(kitchen && !kitchen.isOpen)}
              onSelect={() => setWhen("now")}
              title="As soon as possible"
              detail={kitchen && !kitchen.isOpen ? "Kitchen closed" : kitchen?.etaMins ? `About ${kitchen.etaMins} min` : undefined}
            />
            <TimeOption selected={when === "later"} onSelect={() => setWhen("later")} title="Schedule for later" />
          </div>
          {kitchen && !kitchen.isOpen ? (
            <p className="text-xs text-muted">{kitchen.name} is closed right now, but you can schedule your order.</p>
          ) : null}
          {when === "later" ? (
            <TextField
              type="datetime-local"
              label="Deliver at"
              hint="Lagos time, from 45 minutes to 7 days ahead."
              min={schedule.min}
              max={schedule.max}
              step={900}
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              required
            />
          ) : null}
        </Card>

        <Card as="section" aria-labelledby="payment" className="flex flex-col gap-2.5">
          <SectionLabel as="h2" className="mx-0">
            <span id="payment">Payment</span>
          </SectionLabel>
          <ChoiceCard
            name="payment"
            value="card"
            label="Card"
            trailing={isTest ? "Test mode" : "via Monnify"}
            checked={method === "card"}
            onChange={() => setMethod("card")}
          />
          <ChoiceCard
            name="payment"
            value="bank_transfer"
            label="Bank transfer"
            trailing={isTest ? "Test mode" : undefined}
            checked={method === "bank_transfer"}
            onChange={() => setMethod("bank_transfer")}
          />
          {isTest ? (
            <Banner tone="info" title="Test mode.">
              Online payments aren&apos;t switched on yet. Your order goes to the kitchen marked as a test order, and no money is taken.
            </Banner>
          ) : null}
        </Card>

        <Card as="section" aria-label="Order total" className="flex flex-col gap-1.5">
          <Row label="Subtotal" value={formatNaira(shown.subtotal)} />
          <Row
            label="Delivery"
            value={delivery ? formatNaira(delivery.fee) : "Add an address"}
            hint={delivery?.distanceKm ? `${delivery.distanceKm.toFixed(1)} km` : undefined}
          />
          <Row label="Service fee" value={formatNaira(shown.service)} />
          <div className="mt-1.5 flex items-baseline justify-between border-t border-divider pt-2.5">
            <span className="text-base font-extrabold text-ink">Total</span>
            <span className="text-lg font-extrabold text-ink tabular-nums">{formatNaira(shown.total)}</span>
          </div>
        </Card>

        {blocker ? (
          <Banner tone="attention" role="status">
            {blocker}
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
      </div>

      <BottomActionBar>
        {address ? (
          <Button size="xl" block icon={<Lock className="size-[18px]" aria-hidden />} loading={placing} disabled={!canPlace} onClick={submit}>
            {label}
          </Button>
        ) : (
          <ButtonLink href="/cart/address" size="xl" block icon={<MapPin className="size-[18px]" aria-hidden />}>
            Add a delivery address
          </ButtonLink>
        )}
      </BottomActionBar>
    </main>
  );
}

function TimeOption({
  selected,
  disabled = false,
  onSelect,
  title,
  detail,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  title: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={
        "flex min-h-12 flex-col items-center justify-center rounded-input px-2 py-2 text-center text-[13px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 " +
        (selected ? "border-2 border-primary bg-mint/60 text-primary" : "border border-border bg-card text-ink hover:bg-background")
      }
    >
      {title}
      {detail ? <span className="text-[11px] font-semibold text-muted">{detail}</span> : null}
    </button>
  );
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between text-[13px] text-muted">
      <span>
        {label}
        {hint ? <span className="text-xs"> · {hint}</span> : null}
      </span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
