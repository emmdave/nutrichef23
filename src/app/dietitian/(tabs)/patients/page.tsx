import { RoleScreen } from "@/components/auth/role-screen";
import { PatientsView } from "@/components/dietitian/patients-view";
import { checkAccess } from "@/lib/auth/session";
import { summarisePatients } from "@/lib/dietitian/core";
import { listSessions } from "@/lib/dietitian/server";

// Dietitian · Patients.
export default function DietitianPatientsPage({ searchParams }: PageProps<"/dietitian/patients">) {
  return (
    <RoleScreen role="dietitian">
      <Patients searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Patients({ searchParams }: { searchParams: PageProps<"/dietitian/patients">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("dietitian")]);
  if (!access.ok) return null;
  const now = new Date();
  const patients = summarisePatients(await listSessions(access.session.userId), now);
  const query = typeof params.q === "string" ? params.q.slice(0, 60) : "";
  return <PatientsView patients={patients} query={query} now={now} />;
}
