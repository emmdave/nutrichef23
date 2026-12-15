import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { PATIENT_TABS, PatientView, type PatientTab } from "@/components/dietitian/patient-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getPatient } from "@/lib/dietitian/server";

// Dietitian · Patient chat & plan. Only for someone who booked this dietitian; anyone else is a 404.
export default function PatientPage({ params, searchParams }: PageProps<"/dietitian/patients/[id]">) {
  return (
    <RoleScreen role="dietitian">
      <Patient params={params} searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Patient({ params, searchParams }: Pick<PageProps<"/dietitian/patients/[id]">, "params" | "searchParams">) {
  const [{ id }, query, access] = await Promise.all([params, searchParams, checkAccess("dietitian")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const patient = await getPatient(access.session.userId, id);
  if (!patient) notFound();
  const tab: PatientTab = PATIENT_TABS.includes(query.tab as PatientTab) ? (query.tab as PatientTab) : "chat";
  return (
    <>
      {tab === "chat" ? <LiveRefresh seconds={8} /> : null}
      <PatientView patient={patient} tab={tab} now={new Date()} />
    </>
  );
}
