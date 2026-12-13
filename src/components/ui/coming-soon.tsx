import { Hammer } from "lucide-react";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";

/** Stand-in body for screens built in later tasks. The role check around it is real. */
export function ComingSoon({ eyebrow, title, what }: { eyebrow?: string; title: string; what: string }) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} />
      <div className="px-5">
        <EmptyState Icon={Hammer} title="This screen is coming next">
          {what}
        </EmptyState>
      </div>
    </>
  );
}
