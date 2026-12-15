import { RoleScreen } from "@/components/auth/role-screen";
import { DocumentsView } from "@/components/chef/documents-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { ROLE_FORMS } from "@/lib/applications/core";
import { documentState } from "@/lib/chef/core";
import { getDocuments } from "@/lib/chef/server";

// Licence and documents: renew or replace. Private to the dietitian and the verification team.
export default function DietitianDocumentsPage() {
  return (
    <RoleScreen role="dietitian">
      <Documents />
    </RoleScreen>
  );
}

async function Documents() {
  const access = await checkAccess("dietitian");
  if (!access.ok) return null;
  const records = await getDocuments(access.session.userId, "dietitian");
  const today = new Date();
  const documents = ROLE_FORMS.dietitian.documents.map((def) => {
    const mine = records.filter((r) => r.kind === def.kind);
    const s = documentState(mine, today);
    const current = mine.filter((r) => r.status === "approved").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { def, state: s.state, daysLeft: s.daysLeft, note: s.note, expiresAt: current?.expiresAt ?? null };
  });
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/dietitian/account" title="Licence and documents" />
      <DocumentsView userId={access.session.userId} documents={documents} role="dietitian" />
    </main>
  );
}
