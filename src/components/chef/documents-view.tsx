"use client";

import { useRef, useState } from "react";
import { LoaderCircle, Upload } from "lucide-react";
import { addVerificationDocument } from "@/lib/chef/actions";
import { DOCUMENT_STATE_LABEL, type DocumentState } from "@/lib/chef/core";
import { DOCUMENT_TYPES, MAX_FILE_BYTES, PHOTO_TYPES, extensionFor, type DocumentDef } from "@/lib/applications/core";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type DocumentSummary = {
  def: DocumentDef;
  state: DocumentState;
  daysLeft: number | null;
  note: string | null;
  expiresAt: string | null;
};

const TONE: Record<DocumentState, "success" | "attention" | "danger" | "neutral"> = {
  approved: "success",
  expiring: "attention",
  expired: "danger",
  pending: "neutral",
  rejected: "danger",
  missing: "danger",
};

/**
 * Upload a renewed or replacement document. Files go straight to the private documents bucket in
 * the chef's own folder; the verification team reviews them. Nobody else can open them.
 */
export function DocumentsView({ userId, documents, role = "chef" }: { userId: string; documents: DocumentSummary[]; role?: "chef" | "fruit_and_blend" | "dietitian" }) {
  return (
    <div className="flex flex-col gap-3.5 px-5 pb-10">
      <p className="text-sm text-muted">Only NutriChef&apos;s verification team can see these. They&apos;re never shown to customers.</p>
      {documents.map((d) => (
        <DocumentCard key={d.def.kind} userId={userId} doc={d} role={role} />
      ))}
    </div>
  );
}

function DocumentCard({ userId, doc, role }: { userId: string; doc: DocumentSummary; role: "chef" | "fruit_and_blend" | "dietitian" }) {
  const { def, state, note, expiresAt } = doc;
  const input = useRef<HTMLInputElement>(null);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const types = def.photosOnly ? PHOTO_TYPES : DOCUMENT_TYPES;
  const label = DOCUMENT_STATE_LABEL[state].label;

  async function upload(file: File) {
    setError(null);
    setSent(false);
    if (!types.includes(file.type)) return setError(def.photosOnly ? "Choose a JPG, PNG or WebP photo." : "Choose a photo or a PDF.");
    if (file.size > MAX_FILE_BYTES) return setError("That file is over 10 MB. Try a smaller one.");
    if (def.expires && !expiry) return setError("Enter the expiry date first.");
    setBusy(true);
    try {
      const path = `${userId}/verification/${def.kind}-${crypto.randomUUID().replace(/-/g, "")}.${extensionFor(file.type)}`;
      const { error: upError } = await createClient().storage.from("private-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (upError) return setError("The upload didn't finish. Check your connection and try again.");
      const result = await addVerificationDocument({ kind: def.kind, path, name: file.name, size: file.size, type: file.type, expiresAt: def.expires ? expiry : null, role });
      if (!result.ok) return setError(result.message);
      setSent(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Card as="section" id={def.kind} padding="lg" aria-labelledby={`${def.kind}-title`} className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex items-start gap-2">
        <h2 id={`${def.kind}-title`} className="flex-1 text-[15px] font-bold text-ink">
          {def.kind === "id_card" ? "Identity (NIN)" : def.label}
        </h2>
        <Badge tone={TONE[state]}>{label}</Badge>
      </div>
      {expiresAt && state !== "missing" ? <p className="-mt-1 text-xs text-muted">Current one expires {formatDate(expiresAt)}</p> : null}
      {note ? <p className="text-[13px] text-muted">{state === "rejected" ? `Reviewer's note: ${note}` : note}</p> : null}

      {def.expires ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold text-ink">Expiry date on the new certificate</span>
          <input
            type="date"
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
            className="min-h-12 rounded-input border border-border bg-card px-3.5 text-[15px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>
      ) : null}

      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      {sent ? (
        <Banner tone="tip" role="status">
          Sent for review. We&apos;ll let you know when it&apos;s checked.
        </Banner>
      ) : null}

      <label className={cn(buttonClasses({ variant: state === "approved" || state === "pending" ? "secondary" : "primary", block: true }), "cursor-pointer", busy && "pointer-events-none opacity-60")}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
        {def.photosOnly ? "Add a photo" : state === "missing" ? "Upload" : "Upload a new one"}
        <input ref={input} type="file" accept={types.join(",")} className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
      </label>
    </Card>
  );
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}
