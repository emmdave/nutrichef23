import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { NutriPreview } from "./preview";
import { SCREENS, type Screen } from "./screens";

export const metadata: Metadata = { title: "Nutri screens preview" };

// Development-only preview of Nutri with canvas sample data. No AI calls: actions are stubs. 404 in production.
export default function NutriDesignPage({ searchParams }: PageProps<"/design/nutri">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: { searchParams: PageProps<"/design/nutri">["searchParams"] }) {
  const { screen } = await searchParams;
  const which = (typeof screen === "string" && (SCREENS as readonly string[]).includes(screen) ? screen : "welcome") as Screen;
  return <NutriPreview screen={which} />;
}
