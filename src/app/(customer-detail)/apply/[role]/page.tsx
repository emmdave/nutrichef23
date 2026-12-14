import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { APPLICABLE_ROLES, APPLY_COPY, ROLE_INFO, roleFromApplySlug } from "@/lib/roles";
import { checkAccess } from "@/lib/auth/session";
import { firstParam } from "@/lib/marketplace/format";
import { ROLE_FORMS, STEP_ORDER, isEditable, stepFromParam, stepLabels, previousStep } from "@/lib/applications/core";
import { getApplication } from "@/lib/applications/server";
import { RoleScreen } from "@/components/auth/role-screen";
import { ApplicationStep } from "@/components/apply/application-step";
import { DocumentsStep } from "@/components/apply/documents-step";
import { Banner } from "@/components/ui/banner";
import { EmptyState, buttonPrimary } from "@/components/ui/empty-state";
import { StepBars } from "@/components/ui/progress";
import { TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = { title: "Apply · NutriChef" };

export function generateStaticParams() {
  return APPLICABLE_ROLES.map((role) => ({ role: APPLY_COPY[role].slug }));
}

// Onboarding · Professional application (canvas): Details → Kitchen/Shop/Vehicle/Licence → Documents → Payout.
export default function ApplyPage({ params, searchParams }: PageProps<"/apply/[role]">) {
  return (
    <RoleScreen role="customer">
      <Body params={params} searchParams={searchParams} />
    </RoleScreen>
  );
}

async function Body({ params, searchParams }: { params: PageProps<"/apply/[role]">["params"]; searchParams: PageProps<"/apply/[role]">["searchParams"] }) {
  const slug = (await params).role;
  const role = roleFromApplySlug(slug);
  if (!role) notFound();
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const { session } = access;
  const form = ROLE_FORMS[role];

  if (session.roles.includes(role)) {
    return (
      <main className="px-5 pt-10">
        <EmptyState
          Icon={BadgeCheck}
          title={`You're already a NutriChef ${ROLE_INFO[role].label.toLowerCase()}`}
          actions={
            <a href={ROLE_INFO[role].home} className={buttonPrimary}>
              Open your dashboard
            </a>
          }
        >
          Switch apps any time from your profile.
        </EmptyState>
      </main>
    );
  }

  const app = await getApplication(session.userId, role);
  const closed = app && (app.status === "rejected" || app.status === "expired");
  if (app && !closed && !isEditable(app.status)) redirect(`/apply/${slug}/sent`);

  // A new application starts at Details. Steps after it need the draft to exist.
  const editable = app && !closed ? app : null;
  let step = stepFromParam(firstParam((await searchParams).step));
  if (!editable) step = "details";
  const n = STEP_ORDER.indexOf(step) + 1;
  const back = previousStep(step);

  return (
    <main className="flex flex-1 flex-col pb-32">
      <TopBar
        backHref={back ? `/apply/${slug}?step=${back}` : "/profile"}
        backLabel={back ? "Previous step" : "Back to profile"}
        leading={<p className="text-[15px] font-semibold text-muted">{`${form.title} · Step ${n} of 4`}</p>}
      />
      <div className="px-5">
        <StepBars total={4} current={n} labels={stepLabels(role)} />
      </div>

      <div className="mt-5 flex flex-col gap-4 px-5">
        {app?.status === "more_information_required" ? (
          <Banner tone="attention" title="Our team needs a bit more from you.">
            {app.reviewNote ?? "Check your answers and documents, then send again."}
          </Banner>
        ) : closed ? (
          <Banner tone="info" title="Your last application wasn't approved.">
            {app.reviewNote ? `${app.reviewNote} ` : ""}You can apply again below.
          </Banner>
        ) : null}

        {step === "documents" && editable ? (
          <DocumentsStep role={role} userId={session.userId} applicationId={editable.id} documents={editable.documents} />
        ) : (
          <ApplicationStep
            key={step}
            role={role}
            step={step === "documents" ? "details" : step}
            defaults={defaultsFor(step, app, session)}
            missingDocs={step === "payout" && editable ? editable.documents.length === 0 : false}
          />
        )}
      </div>
    </main>
  );
}

function defaultsFor(
  step: string,
  app: Awaited<ReturnType<typeof getApplication>>,
  session: { fullName: string | null; phone: string | null; email: string | null },
): Record<string, string> {
  if (step === "details") {
    return {
      full_name: app?.fullName ?? session.fullName ?? "",
      phone: app?.phone ?? session.phone ?? "",
      email: app?.email ?? session.email ?? "",
      date_of_birth: app?.dateOfBirth ?? "",
      address: app?.address ?? "",
    };
  }
  if (step === "payout") return { ...(app?.payout ?? {}) };
  return { ...(app?.details ?? {}) };
}
