"use client";

import { useState, useTransition } from "react";
import { reviewApplication, reviewDocument } from "@/lib/admin/actions";
import { APPROVE_LABEL, CHECKLISTS, checklistComplete, type Decision } from "@/lib/admin/core";
import type { ApplicableRole } from "@/lib/roles";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { TextAreaField } from "@/components/ui/field";

/**
 * Checklist, note and the three decisions for an application. Approve stays off until every item
 * is ticked; Reject and Request changes need a note (the applicant reads it).
 */
export function ApplicationReviewForm({ applicationId, role }: { applicationId: string; role: ApplicableRole }) {
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [running, setRunning] = useState<Decision | null>(null);
  const complete = checklistComplete(role, checked);

  const decide = (decision: Decision) => {
    setError(null);
    if (decision !== "approve" && !note.trim()) {
      setNoteError("Write a note to the applicant first. They'll see it.");
      return;
    }
    setNoteError(null);
    setRunning(decision);
    start(async () => {
      const result = await reviewApplication(applicationId, decision, note, checked);
      if (!result.ok) setError(result.message);
      setRunning(null);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="rounded-card bg-background p-4">
        <legend className="float-left mb-3 w-full text-sm font-bold text-ink">Checklist</legend>
        <div className="clear-both flex flex-col gap-3">
          {CHECKLISTS[role].map((c) => (
            <Checkbox
              key={c.key}
              label={c.label}
              checked={checked.includes(c.key)}
              onChange={(e) => setChecked((prev) => (e.target.checked ? [...prev, c.key] : prev.filter((k) => k !== c.key)))}
            />
          ))}
        </div>
      </fieldset>

      <TextAreaField
        label="Note to applicant (sent if you reject or request changes)"
        placeholder="E.g. Please upload a clearer photo of your cooking area"
        rows={3}
        maxLength={500}
        value={note}
        error={noteError}
        onChange={(e) => {
          setNote(e.target.value);
          if (noteError && e.target.value.trim()) setNoteError(null);
        }}
      />

      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2.5">
        <Button variant="danger" size="lg" loading={running === "reject"} disabled={pending} onClick={() => decide("reject")}>
          Reject
        </Button>
        <Button variant="secondary" size="lg" loading={running === "request_changes"} disabled={pending} onClick={() => decide("request_changes")}>
          Request changes
        </Button>
        <Button size="lg" loading={running === "approve"} disabled={pending || !complete} onClick={() => decide("approve")} aria-describedby={complete ? undefined : "approve-hint"}>
          {APPROVE_LABEL[role]}
        </Button>
      </div>
      {!complete ? (
        <p id="approve-hint" className="-mt-2 text-right text-xs text-muted">
          Tick every checklist item to approve.
        </p>
      ) : null}
    </div>
  );
}

/** Approve or reject a renewed document. A rejection needs a note to the owner. */
export function RenewalReviewForm({ documentId }: { documentId: string }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [running, setRunning] = useState<"approve" | "reject" | null>(null);

  const decide = (approve: boolean) => {
    setError(null);
    if (!approve && !note.trim()) {
      setNoteError("Tell the owner what to fix. They'll see this.");
      return;
    }
    setNoteError(null);
    setRunning(approve ? "approve" : "reject");
    start(async () => {
      const result = await reviewDocument(documentId, approve, note);
      if (!result.ok) setError(result.message);
      setRunning(null);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <TextAreaField
        label="Note to the owner (sent if you reject)"
        placeholder="E.g. The certificate photo is cut off at the bottom"
        rows={3}
        maxLength={500}
        value={note}
        error={noteError}
        onChange={(e) => {
          setNote(e.target.value);
          if (noteError && e.target.value.trim()) setNoteError(null);
        }}
      />
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button variant="danger" size="lg" loading={running === "reject"} disabled={pending} onClick={() => decide(false)}>
          Reject
        </Button>
        <Button size="lg" loading={running === "approve"} disabled={pending} onClick={() => decide(true)}>
          Approve document
        </Button>
      </div>
    </div>
  );
}
