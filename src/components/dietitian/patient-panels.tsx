"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { addNote, deleteNote, sendPlan, updateSession } from "@/lib/dietitian/actions";
import { sessionActions, whenLabel, type SessionAction } from "@/lib/dietitian/core";
import type { Note } from "@/lib/dietitian/server";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";

const ACTION_LABEL: Record<SessionAction, string> = { start: "Start session", complete: "Mark as done", no_show: "Patient didn't come" };

/** Start / done / no-show for the session in front of the dietitian. */
export function SessionActions({ appointmentId, status, scheduledAt, nowIso }: { appointmentId: string; status: string; scheduledAt: string; nowIso: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<SessionAction | null>(null);
  const actions = sessionActions({ status: status as never, scheduledAt }, new Date(nowIso));
  if (!actions.length) return null;

  function run(action: SessionAction) {
    setError(null);
    setBusy(action);
    start(async () => {
      const r = await updateSession(appointmentId, action);
      if (!r.ok) setError(r.message);
      setBusy(null);
    });
  }

  return (
    <div className="flex flex-col gap-2 px-5 pt-3">
      <div className="flex gap-2">
        {actions.map((a) => (
          <Button
            key={a}
            size="md"
            variant={a === "no_show" ? "secondary" : a === "complete" && actions.includes("start") ? "secondary" : "primary"}
            className="flex-1"
            loading={pending && busy === a}
            disabled={pending}
            onClick={() => run(a)}
          >
            {ACTION_LABEL[a]}
          </Button>
        ))}
      </div>
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
    </div>
  );
}

/** Private notes: only the dietitian who wrote them can ever read them. */
export function NotesPanel({ patientId, appointmentId, notes, nowIso }: { patientId: string; appointmentId: string | null; notes: Note[]; nowIso: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const now = new Date(nowIso);

  function save() {
    setError(null);
    start(async () => {
      const r = await addNote(patientId, appointmentId, text, "");
      if (!r.ok) setError(r.message);
      else setText("");
    });
  }

  return (
    <div className="flex flex-col gap-3 px-5 pt-4 pb-10">
      <p className="text-[13px] text-muted">Only you can see these notes. Not the patient, and not NutriChef staff.</p>
      <Card padding="md" className="flex flex-col gap-3">
        <TextAreaField label="New note" rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="What you discussed, what to check next time" />
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
        <Button size="md" onClick={save} loading={pending} disabled={!text.trim()}>
          Save note
        </Button>
      </Card>
      {notes.length ? (
        <ul className="flex flex-col gap-2.5" aria-label="Notes">
          {notes.map((n) => (
            <NoteCard key={n.id} note={n} when={whenLabel(new Date(n.createdAt), now)} />
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted">No notes yet.</p>
      )}
    </div>
  );
}

function NoteCard({ note, when }: { note: Note; when: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <li>
      <Card padding="md" className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted">{when}</p>
          {confirm ? (
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfirm(false)} disabled={pending}>
                Keep
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteNote(note.id);
                    if (!r.ok) setError(r.message);
                  })
                }
              >
                Delete note
              </Button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirm(true)}
              aria-label="Delete note"
              className="flex size-9 items-center justify-center rounded-full text-muted outline-none hover:bg-background hover:text-danger focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="text-sm whitespace-pre-wrap text-ink">{note.note}</p>
        {error ? <p className="text-xs text-danger">{error}</p> : null}
      </Card>
    </li>
  );
}

/** Send (or send again) a saved plan in the chat. */
export function SendPlanButton({ threadId, planId, sent }: { threadId: string; planId: string; sent: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-1 flex-col gap-1">
      <Button
        size="md"
        variant={sent ? "secondary" : "primary"}
        block
        loading={pending}
        disabled={done}
        onClick={() =>
          start(async () => {
            const r = await sendPlan(threadId, planId);
            if (!r.ok) setError(r.message);
            else setDone(true);
          })
        }
      >
        {done ? "Sent" : sent ? "Send again" : "Send to patient"}
      </Button>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}
