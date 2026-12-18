import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { AppointmentView } from "@/components/customer/appointment-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getMyAppointment } from "@/lib/consultations/server";
import { chatWithDietitian, isSharingHealth } from "@/lib/messages/server";

// One consultation, for the patient who booked it only.
export default function AppointmentPage({ params }: PageProps<"/appointments/[id]">) {
  return (
    <RoleScreen role="customer">
      <Appointment params={params} />
    </RoleScreen>
  );
}

async function Appointment({ params }: { params: PageProps<"/appointments/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const appointment = await getMyAppointment(access.session.userId, id);
  if (!appointment) notFound();
  const userId = access.session.userId;
  const [chatId, sharing] = await Promise.all([
    chatWithDietitian(userId, appointment.dietitianUserId),
    isSharingHealth(userId, appointment.dietitianUserId),
  ]);
  return <AppointmentView appointment={appointment} chatId={chatId} sharingHealth={sharing} />;
}
