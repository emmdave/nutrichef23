import "server-only";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { requireSupabaseEnv } from "./env";

// Supabase client for Server Components, Server Actions and Route Handlers.
// Acts as the signed-in user, so row-level security applies.
export async function createClient() {
  // Read cookies first: this marks the caller as per-request (never prerendered).
  const cookieStore = await cookies();
  // The Supabase client reads the clock (token expiry). Tell Next.js this is request-time work,
  // so it is never captured in a prerendered shell.
  await io();
  const { url, key } = requireSupabaseEnv();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
