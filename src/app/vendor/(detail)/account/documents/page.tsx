import { RoleScreen } from "@/components/auth/role-screen";
import { DocumentsView } from "@/components/chef/documents-view";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { ROLE_FORMS } from "@/lib/applications/core";
import { documentState } from "@/lib/chef/core";
import { getDocuments } from "@/lib/chef/server";

// Verification documents: renew a certificate or replace a document. Private to the vendor and the
// verification team.
export default function VendorDocumentsPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <Documents />
    </RoleScreen>
  );
}

async function Documents() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const records = await getDocuments(access.session.userId, "fruit_and_blend");
  const today = new Date();
  const documents = ROLE_FORMS.fruit_and_blend.documents.map((def) => {
    const mine = records.filter((r) => r.kind === def.kind);
    const s = documentState(mine, today);
    const current = mine.filter((r) => r.status === "approved").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { def, state: s.state, daysLeft: s.daysLeft, note: s.note, expiresAt: current?.expiresAt ?? null };
  });
  return (
    <main className="flex flex-1 flex-col">
      <TopBar backHref="/vendor/account" title="Verification documents" />
      <DocumentsView userId={access.session.userId} documents={documents} role="fruit_and_blend" />
    </main>
  );
}
