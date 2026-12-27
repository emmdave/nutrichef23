import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLE_FORMS, stepLabels, type StoredDocument } from "@/lib/applications/core";
import { RoleChoice } from "@/components/onboarding/role-choice";
import { GoalsForm } from "@/components/onboarding/goals-form";
import { HealthForm } from "@/components/onboarding/health-form";
import { ApplicationStep } from "@/components/apply/application-step";
import { DocumentsStep } from "@/components/apply/documents-step";
import { ApplicationSentView } from "@/components/apply/application-sent-view";
import { StepBars } from "@/components/ui/progress";
import { TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = { title: "Onboarding screens preview" };

// Development-only preview of the onboarding screens with sample data. 404 in production.

const USER = "3d4e5f60-7182-4930-9c4d-5e6f7a8b9c0d";
const APP = "4e5f6071-8293-4a41-8d5e-6f7a8b9c0d1e";
const docs: StoredDocument[] = [
  { kind: "id_card", label: "ID card", path: `${USER}/applications/${APP}/id_card-a1.jpg`, name: "nin-slip.jpg", size: 1258291, uploaded_at: "2026-12-14T16:00:00Z", expires_at: null },
  { kind: "kitchen_photos", label: "Kitchen photos", path: `${USER}/applications/${APP}/kitchen_photos-a1.jpg`, name: "stove.jpg", size: 800000, uploaded_at: "2026-12-14T16:00:00Z", expires_at: null },
  { kind: "kitchen_photos", label: "Kitchen photos", path: `${USER}/applications/${APP}/kitchen_photos-a2.jpg`, name: "counter.jpg", size: 800000, uploaded_at: "2026-12-14T16:00:00Z", expires_at: null },
  { kind: "kitchen_photos", label: "Kitchen photos", path: `${USER}/applications/${APP}/kitchen_photos-a3.jpg`, name: "storage.jpg", size: 800000, uploaded_at: "2026-12-14T16:00:00Z", expires_at: null },
];

const SCREENS = ["role", "goals", "goals-new", "health", "details", "work", "rider", "documents", "payout", "sent", "more-info"] as const;

export default function OnboardingPreview({ searchParams }: PageProps<"/design/onboarding">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

function ApplyFrame({ step, children, role = "chef" }: { step: number; children: React.ReactNode; role?: "chef" | "rider" }) {
  return (
    <main className="flex flex-1 flex-col pb-32">
      <TopBar backHref="/design/onboarding" leading={<p className="text-[15px] font-semibold text-muted">{`${ROLE_FORMS[role].title} · Step ${step} of 4`}</p>} />
      <div className="px-5">
        <StepBars total={4} current={step} labels={stepLabels(role)} />
      </div>
      <div className="mt-5 flex flex-col gap-4 px-5">{children}</div>
    </main>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/onboarding">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "role";
  const now = new Date("2026-12-14T17:00:00Z");

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <nav className="flex flex-wrap gap-x-3 gap-y-1 px-5 pt-3 text-xs font-bold text-primary" aria-label="Preview screens">
        {SCREENS.map((s) => (
          <Link key={s} href={`/design/onboarding?screen=${s}`} className={s === which ? "underline" : ""}>
            {s}
          </Link>
        ))}
      </nav>
      {which === "role" ? (
        <RoleChoice next={null} />
      ) : which === "goals" ? (
        <GoalsForm name="David" area={null} goals={["eat_healthier", "lose_weight"]} avoided={["Seafood"]} next={null} />
      ) : which === "goals-new" ? (
        <GoalsForm name={null} area={null} goals={["manage_blood_sugar"]} avoided={[]} next={null} />
      ) : which === "health" ? (
        <main className="flex flex-1 flex-col pb-32">
          <TopBar title="Health goals" subtitle="Only you can see this" backHref="/design/onboarding" />
          <HealthForm
            health={{ goals: ["lose_weight", "heart_health"], avoidedFoods: ["Pork", "Okra"], age: 34, sex: "male", heightCm: 178, weightKg: 84, activityLevel: "light", onboardedAt: null }}
            cleared={false}
          />
        </main>
      ) : which === "details" ? (
        <ApplyFrame step={1}>
          <ApplicationStep role="chef" step="details" defaults={{ full_name: "Ada Okafor", phone: "+2348012345678", email: "", date_of_birth: "", address: "" }} missingDocs={false} />
        </ApplyFrame>
      ) : which === "work" ? (
        <ApplyFrame step={2}>
          <ApplicationStep role="chef" step="work" defaults={{ kitchen_name: "Mama Ada's Kitchen" }} missingDocs={false} />
        </ApplyFrame>
      ) : which === "rider" ? (
        <ApplyFrame step={2} role="rider">
          <ApplicationStep role="rider" step="work" defaults={{}} missingDocs={false} />
        </ApplyFrame>
      ) : which === "documents" ? (
        <ApplyFrame step={3}>
          <DocumentsStep role="chef" userId={USER} applicationId={APP} documents={docs} />
        </ApplyFrame>
      ) : which === "payout" ? (
        <ApplyFrame step={4}>
          <ApplicationStep role="chef" step="payout" defaults={{}} missingDocs={false} />
        </ApplyFrame>
      ) : (
        <ApplicationSentView
          role="chef"
          status={which === "sent" ? "submitted" : "more_information_required"}
          reference="APP-7F3A21C9"
          reviewNote={which === "sent" ? null : "Your health certificate photo is blurry. Please upload a clearer one."}
          submittedAt="2026-12-14T16:42:00Z"
          now={now}
        />
      )}
    </div>
  );
}
