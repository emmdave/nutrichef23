import Link from "next/link";
import { ExternalLink, FileText, Image as ImageIcon, Lock, ShieldCheck } from "lucide-react";
import { ROLE_FORMS } from "@/lib/applications/core";
import { agoLabel, ageFrom, clockLabel, expiryLabel, isImagePath, ROLE_PLURAL, ROLE_SINGULAR, waitingLabel, type QueueFilter } from "@/lib/admin/core";
import type { QueueItem, ReviewApplication, ReviewRenewal } from "@/lib/admin/server";
import { cn } from "@/lib/cn";
import type { ApplicableRole } from "@/lib/roles";
import { Avatar } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Card } from "@/components/ui/card";
import { ChipLink } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { AdminHeader } from "./admin-header";
import { ApplicationReviewForm, RenewalReviewForm } from "./review-forms";

export type VerificationData = {
  filter: QueueFilter;
  items: QueueItem[];
  counts: Record<QueueFilter, number>;
  oldest: string | null;
  application: ReviewApplication | null;
  renewal: ReviewRenewal | null;
  now: Date;
};

const FILTERS: { value: QueueFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "chef", label: "Chefs" },
  { value: "dietitian", label: "Dietitians" },
  { value: "fruit_and_blend", label: "Vendors" },
  { value: "rider", label: "Riders" },
  { value: "renewals", label: "Renewals" },
];

const AVATAR_TONE: Record<ApplicableRole, "primary" | "mint" | "attention" | "neutral"> = {
  chef: "primary",
  dietitian: "mint",
  fruit_and_blend: "attention",
  rider: "neutral",
};

function hrefFor(filter: QueueFilter, item?: QueueItem) {
  const p = new URLSearchParams();
  if (filter !== "all") p.set("filter", filter);
  if (item) p.set(item.kind === "renewal" ? "doc" : "app", item.id);
  const qs = p.toString();
  return qs ? `/admin/verification?${qs}` : "/admin/verification";
}

/** Admin · Verification queue: applications (and renewed documents) on the left, the review on the right. */
export function VerificationView({ filter, items, counts, oldest, application, renewal, now }: VerificationData) {
  const selectedId = application?.id ?? renewal?.id ?? null;
  const subtitle = counts.all
    ? `${counts.all} ${counts.all === 1 ? "application" : "applications"} waiting${oldest ? ` · oldest ${waitingLabel(oldest, now)}` : ""}${counts.renewals ? ` · ${counts.renewals} renewed ${counts.renewals === 1 ? "document" : "documents"}` : ""}`
    : counts.renewals
      ? `No applications waiting · ${counts.renewals} renewed ${counts.renewals === 1 ? "document" : "documents"}`
      : "Nothing waiting for review";

  return (
    <main>
      <AdminHeader title="Verification queue" subtitle={subtitle} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.4fr)]">
        <Card padding="none" className="overflow-hidden">
          <div role="group" aria-label="Filter the queue" className="flex flex-wrap gap-1.5 border-b border-border p-3">
            {FILTERS.map((f) => (
              <ChipLink key={f.value} href={hrefFor(f.value)} selected={filter === f.value} selectedTone="dark" size="sm">
                {f.label} {counts[f.value]}
              </ChipLink>
            ))}
          </div>
          {items.length ? (
            <ul>
              {items.map((item, i) => {
                const selected = item.id === selectedId;
                return (
                  <li key={item.id} className="border-b border-divider last:border-b-0">
                    <Link
                      href={hrefFor(filter, item)}
                      scroll={false}
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "flex items-center gap-3 border-l-[3px] px-4 py-3.5 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
                        selected ? "border-l-primary bg-mint/40" : "border-l-transparent",
                      )}
                    >
                      <Avatar name={item.name} size="md" tone={AVATAR_TONE[item.role]} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ink">{item.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {item.kind === "renewal" ? `${item.label} · ${ROLE_SINGULAR[item.role]}` : ROLE_SINGULAR[item.role]}
                          {item.area ? ` · ${item.area}` : ""} · {agoLabel(item.since, now)}
                        </span>
                      </span>
                      {item.own ? (
                        <Tag tone="neutral">Yours</Tag>
                      ) : i === 0 && item.kind === "application" && filter === "all" && items.length > 1 ? (
                        <Tag tone="attention">Oldest</Tag>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-4">
              <EmptyState Icon={ShieldCheck} title={filter === "renewals" ? "No renewed documents" : "Queue is clear"}>
                {filter === "renewals"
                  ? "Documents partners renew from their account show here."
                  : "New chef, vendor, rider and dietitian applications show here when they're sent."}
              </EmptyState>
            </div>
          )}
        </Card>

        {application ? <ApplicationPanel app={application} now={now} /> : renewal ? <RenewalPanel doc={renewal} now={now} /> : null}
      </div>
    </main>
  );
}

function PrivacyNote() {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted">
      <Lock className="size-3.5" aria-hidden />
      Private documents · every view is logged
    </p>
  );
}

function DocumentLink({ href, name, path }: { href: string; name: string; path: string }) {
  const Icon = isImagePath(path) ? ImageIcon : FileText;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-10 items-center gap-2 rounded-input border border-border bg-card px-3 text-[13px] font-semibold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Icon className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function ApplicationPanel({ app, now }: { app: ReviewApplication; now: Date }) {
  const form = ROLE_FORMS[app.role];
  const reviewable = ["submitted", "under_review", "professional_verification_pending", "health_verification_pending"].includes(app.status);
  const headline = [form.title, app.details.cuisines ?? app.details.products ?? app.details.specialisations, (app.details.operating_location ?? "").split(",")[0]]
    .filter(Boolean)
    .join(" · ");
  const age = ageFrom(app.dateOfBirth, now);
  const facts: { label: string; value: string }[] = [
    { label: "Phone", value: app.phone },
    ...(app.email ? [{ label: "Email", value: app.email }] : []),
    ...(age !== null ? [{ label: "Age", value: String(age) }] : []),
    ...form.workFields
      .filter((f) => app.details[f.name])
      .map((f) => ({
        label: f.label,
        value: f.kind === "select" ? (f.options?.find((o) => o.id === app.details[f.name])?.label ?? app.details[f.name]) : app.details[f.name],
      })),
    { label: "Reference", value: app.reference },
    ...(app.submittedAt ? [{ label: "Sent", value: clockLabel(app.submittedAt, now) }] : []),
  ];
  const last = app.history.at(-1);

  return (
    <Card as="section" padding="lg" aria-labelledby="review-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={app.fullName} size="lg" tone="primary" />
          <div className="min-w-0">
            <h2 id="review-title" className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">
              {app.fullName}
            </h2>
            <p className="truncate text-[13px] text-muted">{headline}</p>
          </div>
        </div>
        <PrivacyNote />
      </div>

      {app.own ? (
        <Banner tone="info" title="This is your own application.">
          Another reviewer has to decide it.
        </Banner>
      ) : null}
      {!reviewable ? (
        <Banner tone="info" title={app.status === "more_information_required" ? "Waiting for the applicant." : "Already decided."}>
          {last?.note ? `Last note: "${last.note}"` : `Status: ${app.status.replace(/_/g, " ")}.`}
        </Banner>
      ) : last?.decision === "request_changes" ? (
        <Banner tone="tip" title="Sent back with changes.">
          {last.note ? `You asked: "${last.note}"` : null}
        </Banner>
      ) : null}

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-xs text-muted">{f.label}</dt>
            <dd className="text-[13px] font-semibold break-words text-ink">{f.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="docs-title">
        <h3 id="docs-title" className="mb-2.5 text-sm font-bold text-ink">
          Documents
        </h3>
        <ul className="grid gap-3 sm:grid-cols-3">
          {form.documents.map((def) => {
            const files = app.documents.filter((d) => d.kind === def.kind);
            const expiry = expiryLabel(files[0]?.expires_at ?? null, now);
            return (
              <li key={def.kind} className="flex flex-col gap-2 rounded-card border border-border p-3">
                <div>
                  <p className="text-[13px] font-bold text-ink">{def.label}</p>
                  <p
                    className={cn(
                      "text-xs",
                      expiry?.state === "expired" ? "font-bold text-danger" : expiry?.state === "soon" ? "font-bold text-attention-ink" : "text-muted",
                    )}
                  >
                    {files.length ? (expiry ? expiry.label : files.length > 1 ? `${files.length} files` : "1 file") : def.min ? "Missing" : "Not sent (optional)"}
                  </p>
                </div>
                {files.map((f, n) => (
                  <DocumentLink
                    key={f.path}
                    href={`/admin/verification/document?app=${app.id}&path=${encodeURIComponent(f.path)}`}
                    name={files.length > 1 ? `${def.kind.includes("photo") ? "Photo" : "File"} ${n + 1}` : f.name}
                    path={f.path}
                  />
                ))}
              </li>
            );
          })}
        </ul>
      </section>

      {reviewable && !app.own ? <ApplicationReviewForm key={app.id} applicationId={app.id} role={app.role} /> : null}
    </Card>
  );
}

function RenewalPanel({ doc, now }: { doc: ReviewRenewal; now: Date }) {
  const expiry = expiryLabel(doc.expiresAt, now);
  const previous = expiryLabel(doc.previousExpiresAt, now);
  return (
    <Card as="section" padding="lg" aria-labelledby="review-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={doc.owner} size="lg" tone="primary" />
          <div className="min-w-0">
            <h2 id="review-title" className="truncate text-xl font-extrabold tracking-[-0.01em] text-ink">
              {doc.owner}
            </h2>
            <p className="truncate text-[13px] text-muted">
              Renewed {doc.label.toLowerCase()} · {ROLE_PLURAL[doc.role].replace(/s$/, "")} · sent {agoLabel(doc.createdAt, now)}
            </p>
          </div>
        </div>
        <PrivacyNote />
      </div>
      {doc.own ? (
        <Banner tone="info" title="This is your own document.">
          Another reviewer has to check it.
        </Banner>
      ) : null}
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">New copy</dt>
          <dd className={cn("text-[13px] font-semibold", expiry?.state === "expired" ? "text-danger" : "text-ink")}>{expiry?.label ?? "No expiry date"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Copy it replaces</dt>
          <dd className="text-[13px] font-semibold text-ink">{previous?.label ?? "None on file"}</dd>
        </div>
      </dl>
      <div className="max-w-sm">
        <DocumentLink href={`/admin/verification/document?doc=${doc.id}`} name={doc.fileName ?? doc.label} path={doc.fileName ?? ""} />
      </div>
      {doc.status === "submitted" && !doc.own ? <RenewalReviewForm key={doc.id} documentId={doc.id} /> : null}
    </Card>
  );
}
