import { Hammer } from "lucide-react";
import { EmptyState } from "./empty-state";

export function AdminComingSoon({ title, what }: { title: string; what: string }) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold text-ink">{title}</h1>
      <EmptyState Icon={Hammer} title="This screen is coming next">
        {what}
      </EmptyState>
    </>
  );
}
