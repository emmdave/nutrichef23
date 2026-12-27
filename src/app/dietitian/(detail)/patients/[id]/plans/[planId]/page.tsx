import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { PlanForm } from "@/components/dietitian/plan-form";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { getPatient, getPlan } from "@/lib/dietitian/server";

export default function EditPlanPage({ params }: PageProps<"/dietitian/patients/[id]/plans/[planId]">) {
  return (
    <RoleScreen role="dietitian">
      <EditPlan params={params} />
    </RoleScreen>
  );
}

async function EditPlan({ params }: { params: PageProps<"/dietitian/patients/[id]/plans/[planId]">["params"] }) {
  const [{ id, planId }, access] = await Promise.all([params, checkAccess("dietitian")]);
  if (!access.ok) return null;
  if (!isUuid(id) || !isUuid(planId)) notFound();
  const [patient, plan] = await Promise.all([getPatient(access.session.userId, id), getPlan(access.session.userId, id, planId)]);
  if (!patient || !plan) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref={`/dietitian/patients/${id}?tab=plan`} title={plan.title} subtitle={`${plan.status === "draft" ? "Draft" : "Sent"} · ${patient.name}`} />
      <PlanForm patientId={id} patientName={patient.name} plan={plan} canSend={Boolean(patient.thread?.active)} />
    </main>
  );
}
