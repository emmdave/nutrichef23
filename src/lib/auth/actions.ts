"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession, holdsRole } from "@/lib/auth/session";
import { ROLE_INFO, isAppRole } from "@/lib/roles";

/**
 * Open a role's app and remember it as the last-used role, so the next sign-in opens it again.
 * The role arrives from the browser, so it is checked against the roles the person holds here,
 * and again by the database (profiles.active_role must be a held role).
 */
export async function switchRole(role: string) {
  if (!isAppRole(role)) throw new Error("Unknown role.");
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!holdsRole(session, role)) throw new Error("You don't have access to that app yet.");

  if (session.activeRole !== role) {
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update({ active_role: role }).eq("id", session.userId);
    if (error) throw new Error("Couldn't switch apps. Please try again.");
  }
  redirect(ROLE_INFO[role].home);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/welcome");
}
