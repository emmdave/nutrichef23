import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { PlanForm } from "@/components/dietitian/plan-form";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getPatient } from "@/lib/dietitian/server";

export default function NewPlanPage({ params }: PageProps<"/dietitian/patients/[id]/plans/new">) {
  return (
    <RoleScreen role="dietitian">
      <NewPlan params={params} />
    </RoleScreen>
  );
}

async function NewPlan({ params }: { params: PageProps<"/dietitian/patients/[id]/plans/new">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("dietitian")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const patient = await getPatient(access.session.userId, id);
  if (!patient) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref={`/dietitian/patients/${id}?tab=plan`} title="New meal plan" subtitle={`For ${patient.name}`} />
      <PlanForm patientId={id} patientName={patient.name} plan={null} canSend={Boolean(patient.thread?.active)} />
    </main>
  );
}
