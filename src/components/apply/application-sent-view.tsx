import Link from "next/link";
import { Check } from "lucide-react";
import { ROLE_FORMS, isEditable, reviewSteps } from "@/lib/applications/core";
import { APPLY_COPY, type ApplicableRole } from "@/lib/roles";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Timeline } from "@/components/ui/timeline";
import { BottomActionBar } from "@/components/ui/top-bar";

/** Onboarding · Under review ("Application sent!") with the review timeline. */
export function ApplicationSentView({
  role,
  status,
  reference,
  reviewNote,
  submittedAt,
  now,
}: {
  role: ApplicableRole;
  status: string;
  reference: string;
  reviewNote: string | null;
  submittedAt: string | null;
  now?: Date;
}) {
  const form = ROLE_FORMS[role];
  const slug = APPLY_COPY[role].slug;
  const needsMore = status === "more_information_required";
  const closed = status === "rejected" || status === "expired";

  return (
    <main className="flex flex-1 flex-col px-5 pt-10 pb-40">
      <div className="mx-auto flex size-[104px] items-center justify-center rounded-full bg-mint">
        <span className="flex size-[68px] items-center justify-center rounded-full bg-primary text-white">
          <Check className="size-8" strokeWidth={3} aria-hidden />
        </span>
      </div>
      <h1 className="mt-6 text-center text-[28px] font-extrabold tracking-[-0.01em] text-ink">
        {needsMore ? "We need a bit more" : closed ? "Application closed" : "Application sent!"}
      </h1>
      <p className="mx-auto mt-2 max-w-xs text-center text-[15px] text-muted">
        {needsMore
          ? (reviewNote ?? "Check your answers and documents, then send again.")
          : closed
            ? "This application wasn't approved. You can apply again."
            : form.sentDetail}
      </p>
      <p className="mt-2 text-center text-xs text-muted">Reference {reference}</p>

      <Card padding="lg" className="mt-7">
        <Timeline steps={reviewSteps(role, status, submittedAt, now)} />
      </Card>

      <BottomActionBar className="flex flex-col gap-1">
        <Link href="/" className={buttonClasses({ size: "xl", block: true })}>
          Order food while you wait
        </Link>
        {isEditable(status) || closed ? (
          <Link href={`/apply/${slug}`} className={buttonClasses({ variant: "link", block: true, className: "min-h-12" })}>
            {closed ? "Apply again" : "Edit my application"}
          </Link>
        ) : null}
      </BottomActionBar>
    </main>
  );
}
