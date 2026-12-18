import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { periodFromParam, periodRange } from "@/lib/admin/core";
import { csvLine } from "@/lib/admin/report";
import { createClient } from "@/lib/supabase/server";

// Overview · Export report: the period's orders as a CSV file. Money and status only; no customer
// names, phones or addresses beyond the area. Read as the admin, so row-level security decides.
export async function GET(request: NextRequest) {
  const session = await getSession();
  const role = session?.adminRole;
  if (!session || !session.roles.includes("admin") || !role || role === "verification") {
    return new NextResponse("Not allowed", { status: 403 });
  }
  const now = new Date();
  const period = periodFromParam(request.nextUrl.searchParams.get("period"));
  const { from, to } = periodRange(period, now);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("order_number, created_at, provider_name, vendor_type, city, status, subtotal, service_fee, delivery_fee, discount_amount, total, payment_status, refund_status, is_test")
    .gte("created_at", from.toISOString())
    .lt("created_at", to.toISOString())
    .neq("status", "pending_payment")
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) return new NextResponse("Could not build the report", { status: 500 });

  const lines = [
    csvLine(["Order", "Placed (Lagos)", "Kitchen", "Type", "City", "Status", "Food", "Service fee", "Delivery fee", "Discount", "Total", "Payment", "Refund", "Test order"]),
    ...(data ?? []).map((o) =>
      csvLine([
        o.order_number,
        new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos" }),
        o.provider_name ?? "",
        o.vendor_type === "fruit_and_blend" ? "Fruit & Blend" : "Chef",
        o.city ?? "",
        o.status,
        o.subtotal,
        o.service_fee,
        o.delivery_fee,
        o.discount_amount,
        o.total,
        o.payment_status,
        o.refund_status,
        o.is_test ? "yes" : "no",
      ]),
    ),
  ];
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nutrichef-orders-${period}-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
