import { notFound } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { APPLICABLE_ROLES, APPLY_COPY, roleFromApplySlug } from "@/lib/roles";
import { RoleScreen } from "@/components/auth/role-screen";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export function generateStaticParams() {
  return APPLICABLE_ROLES.map((role) => ({ role: APPLY_COPY[role].slug }));
}

// The application form itself is built with onboarding (a later task).
export default async function ApplyPage({ params }: PageProps<"/apply/[role]">) {
  const role = roleFromApplySlug((await params).role);
  if (!role) notFound();
  return (
    <RoleScreen role="customer">
      <PageHeader title={APPLY_COPY[role].title} />
      <div className="px-5">
        <EmptyState Icon={ClipboardList} title="Applications open soon">
          You&apos;ll apply here with your details and documents. Our team reviews each application before the
          dashboard opens.
        </EmptyState>
      </div>
    </RoleScreen>
  );
}
