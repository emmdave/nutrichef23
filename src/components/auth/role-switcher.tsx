import { ArrowLeftRight, ChevronRight } from "lucide-react";
import { switchRole } from "@/lib/auth/actions";
import type { Session } from "@/lib/auth/session";
import { PROFESSIONAL_ROLES, ROLE_INFO, type AppRole } from "@/lib/roles";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * Buttons to move between the apps this person may use. In a professional app it leads with
 * "Switch to customer app"; it lists every other professional role they hold with "Open dashboard".
 * Each button runs switchRole on the server, which also remembers the choice for next sign-in.
 */
export function RoleSwitcher({
  session,
  current,
  tone = "light",
}: {
  session: Session;
  current: AppRole;
  tone?: "light" | "dark";
}) {
  const others = PROFESSIONAL_ROLES.filter((r) => r !== current && session.roles.includes(r));
  const rows: { role: AppRole; title: string; action: string }[] = [
    ...(current === "customer" ? [] : [{ role: "customer" as const, title: "Switch to customer app", action: "" }]),
    ...others.map((role) => ({ role, title: ROLE_INFO[role].label, action: "Open dashboard" })),
  ];
  if (!rows.length) return null;

  const dark = tone === "dark";
  return (
    <ul className={dark ? "space-y-1" : "divide-y divide-border overflow-hidden rounded-card border border-border bg-card"}>
      {rows.map(({ role, title, action }) => (
        <li key={role}>
          <form action={switchRole.bind(null, role)}>
            <SubmitButton
              className={`flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset ${
                dark
                  ? "rounded-input text-white/80 hover:bg-white/5 hover:text-white focus-visible:ring-bright-green"
                  : "font-medium hover:bg-background focus-visible:ring-primary"
              }`}
            >
              {role === "customer" ? (
                <ArrowLeftRight className={`size-[18px] shrink-0 ${dark ? "" : "text-primary"}`} aria-hidden />
              ) : null}
              <span className="flex-1">{title}</span>
              {action ? <span className={`text-sm font-semibold ${dark ? "text-bright-green" : "text-primary"}`}>{action}</span> : null}
              {!dark ? <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden /> : null}
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}
