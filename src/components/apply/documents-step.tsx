"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, FileText, LoaderCircle, Plus, Upload, X } from "lucide-react";
import { attachDocument, removeDocument } from "@/lib/applications/actions";
import {
  DOCUMENT_TYPES,
  MAX_FILE_BYTES,
  PHOTO_TYPES,
  ROLE_FORMS,
  documentFolder,
  extensionFor,
  formatBytes,
  missingDocuments,
  type DocumentDef,
  type StoredDocument,
} from "@/lib/applications/core";
import { APPLY_COPY, type ApplicableRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { Banner } from "@/components/ui/banner";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BottomActionBar } from "@/components/ui/top-bar";

/**
 * Step 3: upload ID, certificates and photos. Files go straight from the phone to the private
 * documents bucket, in the applicant's own folder; the server then checks the file is there
 * before adding it to the application. Only the applicant and the verification team can open them.
 */
export function DocumentsStep({
  role,
  userId,
  applicationId,
  documents: initialDocs,
}: {
  role: ApplicableRole;
  userId: string;
  applicationId: string;
  documents: StoredDocument[];
}) {
  const [documents, setDocuments] = useState(initialDocs);
  const defs = ROLE_FORMS[role].documents;
  const missing = missingDocuments(role, documents);
  const slug = APPLY_COPY[role].slug;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="mb-1">
        <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.01em] text-ink">Upload your documents</h2>
        <p className="mt-1.5 text-sm text-muted">Only NutriChef&apos;s verification team can see these. They&apos;re never shown to customers.</p>
      </div>
      {defs.map((def) => (
        <DocumentCard
          key={def.kind}
          role={role}
          def={def}
          folder={documentFolder(userId, applicationId)}
          files={documents.filter((d) => d.kind === def.kind)}
          onChange={setDocuments}
        />
      ))}
      {missing.length ? (
        <p className="text-xs text-muted">Still needed before you send: {missing.join(", ")}. You can add them later too.</p>
      ) : null}
      <BottomActionBar>
        <Link href={`/apply/${slug}?step=payout`} className={buttonClasses({ size: "xl", block: true })}>
          Continue
        </Link>
      </BottomActionBar>
    </div>
  );
}

function DocumentCard({
  role,
  def,
  folder,
  files,
  onChange,
}: {
  role: ApplicableRole;
  def: DocumentDef;
  folder: string;
  files: StoredDocument[];
  onChange: (docs: StoredDocument[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [expiry, setExpiry] = useState(files[0]?.expires_at ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = files.length >= Math.max(def.min, 1);
  const multi = def.max > 1;
  const canAdd = files.length < def.max || !multi;
  const types = def.photosOnly ? PHOTO_TYPES : DOCUMENT_TYPES;

  async function upload(file: File) {
    setError(null);
    if (!types.includes(file.type)) return setError(def.photosOnly ? "Choose a JPG, PNG or WebP photo." : "Choose a photo or a PDF.");
    if (file.size > MAX_FILE_BYTES) return setError("That file is over 10 MB. Try a smaller photo.");
    if (def.expires && !expiry) return setError("Enter the expiry date first.");
    setBusy(true);
    try {
      const path = `${folder}${def.kind}-${crypto.randomUUID().replace(/-/g, "")}.${extensionFor(file.type)}`;
      const { error: upError } = await createClient().storage.from("private-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (upError) return setError("The upload didn't finish. Check your connection and try again.");
      const result = await attachDocument(role, { kind: def.kind, path, name: file.name, size: file.size, type: file.type, expiresAt: def.expires ? expiry : null });
      if (!result.ok) return setError(result.message);
      onChange(result.documents);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(path: string) {
    setBusy(true);
    const result = await removeDocument(role, path);
    setBusy(false);
    if (!result.ok) return setError(result.message);
    onChange(result.documents);
  }

  return (
    <Card as="section" padding="lg" tone={!done && !multi ? "selected" : "default"} aria-label={def.label} className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <h3 className="flex-1 text-[15px] font-bold text-ink">
          {def.label}
          {def.min === 0 ? <span className="font-semibold text-muted"> (if you have one)</span> : null}
        </h3>
        {multi ? (
          <span className="text-xs font-semibold text-muted">{`${files.length} of ${def.max}`}</span>
        ) : done ? (
          <span className="flex items-center gap-1 text-xs font-bold text-primary">
            <Check className="size-3.5" strokeWidth={3} aria-hidden /> Uploaded
          </span>
        ) : null}
      </div>

      {!multi && files[0] ? (
        <p className="flex items-center gap-2 text-xs text-muted">
          <span className="min-w-0 flex-1 truncate">
            {files[0].name} · {formatBytes(files[0].size)}
            {files[0].expires_at ? ` · expires ${files[0].expires_at}` : ""}
          </span>
        </p>
      ) : null}

      {multi ? (
        <ul className="flex flex-wrap gap-2.5">
          {files.map((f) => (
            <li key={f.path} className="relative flex size-16 flex-col items-center justify-center gap-0.5 rounded-input bg-mint text-primary">
              <FileText className="size-5" aria-hidden />
              <span className="w-14 truncate text-center text-[10px] text-muted">{f.name}</span>
              <button
                type="button"
                onClick={() => remove(f.path)}
                disabled={busy}
                aria-label={`Remove ${f.name}`}
                className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border border-border bg-card text-muted outline-none hover:text-danger focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
          {canAdd ? (
            <li>
              <button
                type="button"
                onClick={() => input.current?.click()}
                disabled={busy}
                aria-label={`Add ${def.label.toLowerCase()}`}
                className="flex size-16 items-center justify-center rounded-input border border-dashed border-field-border bg-background text-primary outline-none hover:bg-mint/40 focus-visible:ring-2 focus-visible:ring-primary"
              >
                {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Plus className="size-5" aria-hidden />}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <>
          {def.expires ? (
            <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
              Expiry date
              <input
                type="date"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                className="min-h-12 rounded-input border border-border bg-card px-3.5 text-[15px] font-medium text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
          ) : null}
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="flex min-h-12 items-center justify-center gap-2 rounded-input border border-dashed border-field-border bg-background text-sm font-bold text-primary outline-none hover:bg-mint/40 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
            {busy ? "Uploading…" : files[0] ? "Replace" : def.photosOnly ? "Upload photo" : "Upload photo or PDF"}
          </button>
        </>
      )}

      <input
        ref={input}
        type="file"
        accept={types.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
    </Card>
  );
}
