import { RoleScreen } from "@/components/auth/role-screen";
import { AppointmentsView } from "@/components/customer/appointments-view";
import { checkAccess } from "@/lib/auth/session";
import { listMyAppointments } from "@/lib/consultations/server";

// Profile > Appointments: the customer's consultations, upcoming first.
export default function AppointmentsPage() {
  return (
    <RoleScreen role="customer">
      <Appointments />
    </RoleScreen>
  );
}

async function Appointments() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  return <AppointmentsView appointments={await listMyAppointments(access.session.userId)} />;
}
