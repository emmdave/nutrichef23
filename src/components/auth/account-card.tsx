import type { Session } from "@/lib/auth/session";

export function displayName(session: Session) {
  return session.fullName?.trim() || session.email?.split("@")[0] || session.phone || "NutriChef member";
}

/** Name and contact of the signed-in person, as at the top of Profile / Account. */
export function AccountCard({ session }: { session: Session }) {
  const name = displayName(session);
  const contact = session.email ?? (session.phone ? `+${session.phone.replace(/^\+/, "")}` : null);
  return (
    <div className="flex items-center gap-4 rounded-card-lg border border-border bg-card p-4">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
        {name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="truncate font-bold">{name}</p>
        {contact ? <p className="truncate text-sm text-muted">{contact}</p> : null}
      </div>
    </div>
  );
}
