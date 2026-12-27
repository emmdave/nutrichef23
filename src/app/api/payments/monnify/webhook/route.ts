import { NextResponse, type NextRequest } from "next/server";
import { monnifyConfig } from "@/lib/payments/monnify";
import { signatureMatches } from "@/lib/payments/monnify-core";
import { settleTransactionReference, settleTransfer } from "@/lib/payments/settle";

// Monnify's webhook (set it in Monnify's dashboard, Developer > Webhook URLs, for "Transaction
// completion" and "Disbursement"): https://<app>/api/payments/monnify/webhook
//
// 1. The "monnify-signature" header must be the HMAC-SHA512 of the raw body with our secret key.
//    Monnify's sandbox sends no signature, so there a missing one is allowed (a wrong one never is).
// 2. The body only tells us which transaction to look at: we ask Monnify for its status and act on that.
// 3. 200 once handled (or not ours); 500 when something failed that a retry can fix, so Monnify resends.

const COLLECTION_EVENTS = new Set(["SUCCESSFUL_TRANSACTION"]);
const TRANSFER_EVENTS = new Set(["SUCCESSFUL_DISBURSEMENT", "FAILED_DISBURSEMENT", "REVERSED_DISBURSEMENT"]);

export async function POST(request: NextRequest) {
  const config = monnifyConfig();
  if (!config) return new NextResponse("Monnify is not configured", { status: 503 });

  const raw = await request.text();
  if (raw.length > 64_000) return new NextResponse("Too large", { status: 413 });
  const signature = request.headers.get("monnify-signature");
  if (signature ? !signatureMatches(raw, signature, config.secretKey) : config.live) {
    return new NextResponse("Bad signature", { status: 401 });
  }

  let event: { eventType?: unknown; eventData?: Record<string, unknown> } | null = null;
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad body", { status: 400 });
  }
  const type = typeof event?.eventType === "string" ? event.eventType : "";
  const data = event?.eventData ?? {};

  try {
    if (COLLECTION_EVENTS.has(type) && typeof data.transactionReference === "string") {
      await settleTransactionReference(config, data.transactionReference);
    } else if (TRANSFER_EVENTS.has(type) && typeof data.reference === "string") {
      await settleTransfer(config, data.reference);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("monnify webhook failed", type, e instanceof Error ? e.message : e);
    return new NextResponse("Try again", { status: 500 });
  }
}
