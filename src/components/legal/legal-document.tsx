import type { ReactNode } from "react";
import { FileText } from "lucide-react";
import { Banner } from "@/components/ui/banner";
import { Card, SectionLabel } from "@/components/ui/card";
import { IconTile, ListGroup, ListRow } from "@/components/ui/list";
import { TopBar } from "@/components/ui/top-bar";
import { COMPANY, LEGAL_REVIEWED, isPlaceholder } from "@/lib/legal/company";
import { cn } from "@/lib/cn";

export type LegalSection = { id: string; title: string; body: ReactNode };

const LEGAL_PAGES = [
  { href: "/legal/terms", title: "Terms of use" },
  { href: "/legal/refunds", title: "Refund policy" },
  { href: "/legal/privacy", title: "Privacy policy" },
] as const;

/**
 * Long-form legal page: title, draft notice (until LEGAL_REVIEWED), contents list, numbered sections,
 * and links to the other legal pages. Text sits in a readable column on the app's background.
 */
export function LegalDocument({
  title,
  href,
  intro,
  sections,
}: {
  title: string;
  href: (typeof LEGAL_PAGES)[number]["href"];
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col pb-12">
      <TopBar title={title} subtitle={<>Effective <Fill value={COMPANY.effectiveDate} /></>} backHref="/" />
      <div className="flex flex-col gap-5 px-5">
        {LEGAL_REVIEWED ? null : (
          <Banner tone="attention" title="Draft for legal review.">
            This page has not yet been checked by a Nigerian lawyer and may change before NutriChef
            launches. Highlighted text is still to be filled in.
          </Banner>
        )}

        <div className="text-[15px] leading-relaxed text-ink">{intro}</div>

        <nav aria-labelledby="legal-contents">
          <Card padding="md">
            <SectionLabel as="h2">
              <span id="legal-contents">Contents</span>
            </SectionLabel>
            <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="rounded-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {i + 1}. {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </Card>
        </nav>

        {sections.map((s, i) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-4">
            <h2 id={`${s.id}-title`} className="mb-2 text-lg font-extrabold tracking-[-0.01em] text-ink">
              {i + 1}. {s.title}
            </h2>
            <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink">{s.body}</div>
          </section>
        ))}

        <section aria-labelledby="legal-more" className="mt-2">
          <SectionLabel as="h2">
            <span id="legal-more">Also read</span>
          </SectionLabel>
          <ListGroup className="mt-2">
            {LEGAL_PAGES.filter((p) => p.href !== href).map((p) => (
              <ListRow key={p.href} href={p.href} leading={<IconTile tone="neutral"><FileText /></IconTile>} title={p.title} />
            ))}
          </ListGroup>
        </section>
      </div>
    </main>
  );
}

/** A company detail. Still-unfilled [placeholders] are highlighted so they can't slip through. */
export function Fill({ value }: { value: string }) {
  if (!isPlaceholder(value)) return <>{value}</>;
  return <mark className="rounded bg-warning-soft px-1 font-semibold text-warning-ink">{value}</mark>;
}

/** A point the lawyer or kobi must decide, shown inline like a placeholder. */
export function Decide({ children }: { children: ReactNode }) {
  return <mark className="rounded bg-warning-soft px-1 font-semibold text-warning-ink">{children}</mark>;
}

export function Bullets({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("flex list-disc flex-col gap-1.5 pl-5 marker:text-muted", className)}>{children}</ul>;
}

export function Term({ children }: { children: ReactNode }) {
  return <strong className="font-bold">{children}</strong>;
}

export function Contact() {
  return (
    <Card padding="md" className="text-sm leading-relaxed">
      <p className="font-bold">
        <Fill value={COMPANY.legalName} />
      </p>
      <p className="text-muted">
        RC <Fill value={COMPANY.rcNumber} /> · <Fill value={COMPANY.address} />
      </p>
      <p className="mt-2">
        Support: <Fill value={COMPANY.supportEmail} /> · <Fill value={COMPANY.supportPhone} />
      </p>
      <p>
        Privacy and data requests: <Fill value={COMPANY.privacyEmail} /> (Data Protection Officer:{" "}
        <Fill value={COMPANY.dpo} />)
      </p>
    </Card>
  );
}
