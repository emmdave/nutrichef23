import { notFound } from "next/navigation";
import { CircleCheck, KeyRound } from "lucide-react";
import { RoleScreen } from "@/components/auth/role-screen";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { Card, SectionLabel } from "@/components/ui/card";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { formatScheduled } from "@/lib/checkout/core";
import { formatNaira } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

// The order just placed. Live tracking (timeline, rider, map) replaces the status line in the
// order tracking task; this shows what was ordered, the total and the delivery code.
export default function OrderPage({ params }: PageProps<"/orders/[id]">) {
  return (
    <RoleScreen role="customer">
      <Order params={params} />
    </RoleScreen>
  );
}

const STATUS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid, sending to the kitchen",
  awaiting_chef: "Waiting for the kitchen to accept",
  accepted: "Accepted by the kitchen",
  preparing: "Being prepared",
  ready_for_pickup: "Ready for the rider",
  rider_assigned: "Rider on the way to the kitchen",
  picked_up: "Picked up",
  arriving: "Arriving",
  delivered: "Delivered",
  cancelled: "Cancelled",
  disputed: "Being looked at by support",
  refunded: "Refunded",
};

async function Order({ params }: { params: PageProps<"/orders/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const [{ data: order }, { data: items }, { data: code }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, order_number, status, is_test, provider_name, subtotal, delivery_fee, service_fee, total, delivery_address, city, scheduled_for, customer_id")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("order_items").select("id, name, quantity, unit_price").eq("order_id", id),
    supabase.from("order_delivery_codes").select("code").eq("order_id", id).maybeSingle(),
  ]);
  // Only the customer's own orders open here (riders and kitchens have their own apps).
  if (!order || order.customer_id !== access.session.userId) notFound();

  return (
    <main className="flex flex-1 flex-col pb-10">
      <TopBar title={`Order ${order.order_number}`} backHref="/" backLabel="Home" />
      <div className="flex flex-col gap-3 px-5">
        <Card padding="lg" className="flex flex-col items-center gap-2 text-center">
          <CircleCheck className="size-10 text-primary" aria-hidden />
          <h2 className="text-lg font-extrabold">{order.status === "pending_payment" ? "Order saved" : "Order placed"}</h2>
          <p className="text-sm text-muted">{STATUS[order.status] ?? order.status}</p>
          {order.scheduled_for ? <p className="text-sm font-semibold">Delivery: {formatScheduled(new Date(order.scheduled_for), new Date())}</p> : null}
          {order.is_test ? <Badge tone="warning">Test order · no payment taken</Badge> : null}
        </Card>

        {code ? (
          <Banner tone="tip" icon={<KeyRound />} title={`Delivery code ${code.code}.`}>
            Give it to the rider when your food arrives, not before.
          </Banner>
        ) : null}

        <Card as="section" aria-labelledby="items" className="flex flex-col gap-2">
          <SectionLabel className="mx-0">
            <span id="items">From {order.provider_name}</span>
          </SectionLabel>
          <ul className="flex flex-col gap-1.5">
            {(items ?? []).map((i) => (
              <li key={i.id} className="flex justify-between gap-3 text-sm">
                <span>
                  {i.quantity} × {i.name}
                </span>
                <span className="tabular-nums">{formatNaira(Number(i.unit_price) * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-col gap-1 border-t border-divider pt-2 text-[13px] text-muted">
            <Line label="Subtotal" value={Number(order.subtotal)} />
            <Line label="Delivery" value={Number(order.delivery_fee)} />
            <Line label="Service fee" value={Number(order.service_fee)} />
            <div className="flex justify-between pt-1 text-base font-extrabold text-ink">
              <span>Total</span>
              <span className="tabular-nums">{formatNaira(Number(order.total))}</span>
            </div>
          </div>
        </Card>

        <Card className="text-sm">
          <p className="font-bold">Delivering to</p>
          <p className="text-muted">{[order.delivery_address, order.city].filter(Boolean).join(", ")}</p>
        </Card>

        <ButtonLink href="/" variant="secondary" block>
          Back to home
        </ButtonLink>
      </div>
    </main>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className="tabular-nums">{formatNaira(value)}</span>
    </div>
  );
}
