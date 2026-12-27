import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { BookingView } from "@/components/customer/booking-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getBooking } from "@/lib/consultations/server";

// "Book a dietitian" (canvas), step two: one dietitian's open times. Only verified dietitians with a
// current licence have this page; anyone else is "not found", even for admins and the dietitian.
export default function BookDietitianPage({ params }: PageProps<"/dietitians/[id]">) {
  return (
    <RoleScreen role="customer">
      <Booking params={params} />
    </RoleScreen>
  );
}

async function Booking({ params }: { params: PageProps<"/dietitians/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const data = await getBooking(id);
  if (!data) notFound();
  // A fresh reference per visit: a retry or double tap reuses it, so only one booking is made.
  return <BookingView data={data} checkoutReference={crypto.randomUUID()} />;
}
