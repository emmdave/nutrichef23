import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canOpenAdminSection, type AdminRole, type AdminSection, type AppRole } from "@/lib/roles";

export type Session = {
  userId: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  /** The role whose app the person used last; opened after sign-in. */
  activeRole: AppRole;
  /** Every role the person holds. Always includes customer. */
  roles: AppRole[];
  adminRole: AdminRole | null;
};

/**
 * The signed-in person, read once per request. Identity comes from the verified sign-in token;
 * roles come from the database through row-level security, so nothing here trusts the browser.
 * Returns null when nobody is signed in.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const userId = claims.sub;
  const [profileResult, rolesResult] = await Promise.all([
    supabase.from("profiles").select("full_name, active_role, deleted_at").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role, admin_role").eq("user_id", userId),
  ]);
  if (profileResult.error) throw new Error(`Could not load profile: ${profileResult.error.message}`);
  if (rolesResult.error) throw new Error(`Could not load roles: ${rolesResult.error.message}`);
  // A deleted account whose sign-in token hasn't expired yet counts as signed out.
  if (profileResult.data?.deleted_at) return null;

  const held = rolesResult.data ?? [];
  const roles = [...new Set<AppRole>(["customer", ...held.map((r) => r.role)])];
  const adminRole = held.find((r) => r.role === "admin")?.admin_role ?? null;

  return {
    userId,
    email: typeof claims.email === "string" && claims.email ? claims.email : null,
    phone: typeof claims.phone === "string" && claims.phone ? claims.phone : null,
    fullName: profileResult.data?.full_name ?? null,
    activeRole: profileResult.data?.active_role ?? "customer",
    roles,
    adminRole,
  };
});

/** The signed-in person, or a redirect to sign in. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session;
}

export function holdsRole(session: Session, role: AppRole): boolean {
  return role === "customer" || session.roles.includes(role);
}

export type Access =
  | { ok: true; session: Session }
  | { ok: false; session: Session; reason: "missing-role" | "admin-section" };

/**
 * Server-side check for a role's page. Call it in every page and Server Action of a role area
 * (the RoleScreen component does this for pages). Layout checks alone are not enough: pages
 * and actions can be reached without their layout re-running.
 */
export async function checkAccess(role: AppRole, adminSection?: AdminSection): Promise<Access> {
  const session = await requireSession();
  if (!holdsRole(session, role)) return { ok: false, session, reason: "missing-role" };
  if (role === "admin" && adminSection && !canOpenAdminSection(session.adminRole, adminSection)) {
    return { ok: false, session, reason: "admin-section" };
  }
  return { ok: true, session };
}
