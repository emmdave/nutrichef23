import { FileText } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TopBar } from "@/components/ui/top-bar";

/** Stand-in until the legal pages are written (task 16). Linked from sign-in and Profile. */
export function LegalPlaceholder({ title }: { title: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <TopBar title={title} backHref="/" />
      <div className="px-5 pt-4">
        <EmptyState
          Icon={FileText}
          title={`Our ${title.toLowerCase()} is being written`}
          actions={
            <ButtonLink href="/" variant="secondary" block>
              Back to NutriChef
            </ButtonLink>
          }
        >
          It will be published here before NutriChef launches.
        </EmptyState>
      </div>
    </main>
  );
}
