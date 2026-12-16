import { RoleScreen } from "@/components/auth/role-screen";
import { VerificationView } from "@/components/admin/verification-view";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { queueFilterFromParam } from "@/lib/admin/core";
import { getReviewApplication, getReviewRenewal, listQueue } from "@/lib/admin/server";

// Admin · Verification. ?filter= narrows the queue (a role, or renewals); ?app= or ?doc= opens one
// for review (the first in the list when none is picked). Verification admins only.
export default function AdminVerificationPage({ searchParams }: PageProps<"/admin/verification">) {
  return (
    <RoleScreen role="admin" adminSection="verification">
      <Verification searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Verification({ searchParams }: { searchParams: PageProps<"/admin/verification">["searchParams"] }) {
  const [params, access] = await Promise.all([searchParams, checkAccess("admin", "verification")]);
  if (!access.ok) return null;
  const userId = access.session.userId;
  const now = new Date();
  const filter = queueFilterFromParam(params.filter);
  const { items, counts } = await listQueue(filter, userId);
  const all = filter === "all" ? items : (await listQueue("all", userId)).items;
  const oldest = all.find((i) => i.kind === "application")?.since ?? null;

  const appId = typeof params.app === "string" && isUuid(params.app) ? params.app : null;
  const docId = typeof params.doc === "string" && isUuid(params.doc) ? params.doc : null;
  const first = items[0];
  const [application, renewal] = await Promise.all([
    appId ? getReviewApplication(appId, userId) : !docId && first?.kind === "application" ? getReviewApplication(first.id, userId) : null,
    docId ? getReviewRenewal(docId, userId) : !appId && first?.kind === "renewal" ? getReviewRenewal(first.id, userId) : null,
  ]);

  return (
    <VerificationView filter={filter} items={items} counts={counts} oldest={oldest} application={application} renewal={renewal} now={now} />
  );
}
