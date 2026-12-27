import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { APPLICABLE_ROLES, APPLY_COPY, roleFromApplySlug } from "@/lib/roles";
import { checkAccess } from "@/lib/auth/session";
import { getApplication } from "@/lib/applications/server";
import { RoleScreen } from "@/components/auth/role-screen";
import { ApplicationSentView } from "@/components/apply/application-sent-view";

export const metadata: Metadata = { title: "Application sent · NutriChef" };

export function generateStaticParams() {
  return APPLICABLE_ROLES.map((role) => ({ role: APPLY_COPY[role].slug }));
}

// Onboarding · Under review (canvas): where the application is in the review.
export default function ApplicationSentPage({ params }: PageProps<"/apply/[role]/sent">) {
  return (
    <RoleScreen role="customer">
      <Body params={params} />
    </RoleScreen>
  );
}

async function Body({ params }: { params: PageProps<"/apply/[role]/sent">["params"] }) {
  const slug = (await params).role;
  const role = roleFromApplySlug(slug);
  if (!role) notFound();
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const app = await getApplication(access.session.userId, role);
  if (!app || app.status === "draft") redirect(`/apply/${slug}`);

  return (
    <ApplicationSentView role={role} status={app.status} reference={app.reference} reviewNote={app.reviewNote} submittedAt={app.submittedAt} />
  );
}
