import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/cart/core";
import { monnifyConfig } from "@/lib/payments/monnify";
import { parsePaymentReference } from "@/lib/payments/monnify-core";
import { settlePaymentReference } from "@/lib/payments/settle";

// Where Monnify's payment page sends the customer back. Monnify adds ?paymentReference=; if it names
// the same order or booking, we ask Monnify about it straight away so the order shows as placed
// without waiting for the webhook. Either way the customer lands on the order or booking, which
// refreshes itself until the payment is in.

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const kind = params.get("kind") === "appointment" ? "appointment" : "order";
  const id = params.get("id");
  const target = new URL(isUuid(id) ? `/${kind === "order" ? "orders" : "appointments"}/${id}` : "/", request.nextUrl.origin);

  const config = monnifyConfig();
  const ref = params.get("paymentReference");
  const named = parsePaymentReference(ref);
  if (config && ref && named && named.kind === kind && named.id === id) {
    try {
      await settlePaymentReference(config, ref);
    } catch (e) {
      console.error("monnify return check failed", e instanceof Error ? e.message : e); // the webhook will still do it
    }
  }
  return NextResponse.redirect(target, { status: 303 });
}
