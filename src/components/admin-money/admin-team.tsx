"use client";

import { useActionState, useState, useTransition } from "react";
import { addAdmin, removeAdmin, type ActionResult, type InviteFormState } from "@/lib/admin-money/actions";
import { ADMIN_ROLE_LABELS, ADMIN_ROLE_NOTES, GRANTABLE_ADMIN_ROLES } from "@/lib/admin-money/core";
import type { TeamMember } from "@/lib/admin-money/server";
import { Avatar } from "@/components/ui/avatar";
import { Banner } from "@/components/ui/banner";
import { Button, buttonClasses } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const INITIAL: InviteFormState = { message: null, ok: false };

/** Admin team list with "Add admin" and remove. Owners (super admins) only. */
export function AdminTeam({ team }: { team: TeamMember[] }) {
  const [adding, setAdding] = useState(false);
  const [state, action] = useActionState(addAdmin, INITIAL);
  const [removing, setRemoving] = useState<string | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();

  return (
    <section className="mt-4 rounded-card-lg border border-border bg-card p-5" aria-labelledby="team-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="team-title" className="text-base font-bold text-ink">
          Admin team
        </h2>
        {!adding ? (
          <Button variant="secondary" size="md" onClick={() => setAdding(true)}>
            Add admin
          </Button>
        ) : null}
      </div>

      {adding ? (
        <form action={action} className="mt-4 grid gap-3 rounded-card bg-background p-4 md:grid-cols-[1fr_220px_auto] md:items-end">
          <TextField label="Email they signed up with" name="email" type="email" autoComplete="off" required error={state.emailError} />
          <SelectField label="Role" name="role" defaultValue="operations">
            {GRANTABLE_ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {ADMIN_ROLE_LABELS[r]}
              </option>
            ))}
          </SelectField>
          <div className="flex gap-2">
            <SubmitButton className={buttonClasses({ size: "lg" })}>Add</SubmitButton>
            <Button variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
          <p className="text-xs text-muted md:col-span-3">
            They need a NutriChef account first. Owners can do everything; give the smallest role that fits.
          </p>
        </form>
      ) : null}

      {state.message ? (
        <Banner tone={state.ok ? "info" : "danger"} role={state.ok ? "status" : "alert"} className="mt-3">
          {state.message}
        </Banner>
      ) : null}
      {result && !result.ok ? (
        <Banner tone="danger" role="alert" className="mt-3">
          {result.message}
        </Banner>
      ) : null}

      <ul className="mt-3 divide-y divide-divider">
        {team.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
            <Avatar name={m.name} size="md" tone={m.role === "super_admin" ? "primary" : "mint"} />
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-bold text-ink">{m.name}</span>
              {m.email ? <span className="text-muted"> · {m.email}</span> : null}
              {m.isMe ? <span className="text-muted"> · you</span> : null}
            </p>
            <p className="text-right text-[13px]">
              <span className="font-bold text-ink">{ADMIN_ROLE_LABELS[m.role] ?? m.role}</span>
              <span className="text-muted"> · {ADMIN_ROLE_NOTES[m.role] ?? ""}</span>
            </p>
            {m.isMe ? null : removing === m.userId ? (
              <span className="flex gap-2">
                <Button
                  size="sm"
                  variant="danger"
                  loading={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await removeAdmin(m.userId);
                      setResult(r);
                      setRemoving(null);
                    })
                  }
                >
                  Remove {m.name.split(" ")[0]}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setRemoving(null)}>
                  Keep
                </Button>
              </span>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setRemoving(m.userId)} aria-label={`Remove ${m.name} from the admin team`}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
