import { ROLE_INFO, roleForPath, type AppRole } from "@/lib/roles";

// Paths a signed-out visitor may open. Everything else sends them to sign in. Monnify's webhook
// calls in without a session; it checks Monnify's signature and re-asks Monnify itself.
export const PUBLIC_PATHS = ["/welcome", "/sign-in", "/auth", "/legal", "/api/payments/monnify/webhook"];

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Turn an untrusted ?next= value into a same-site path, or null.
 * Blocks other sites ("//evil.com", "https://...", "/\\evil.com") and the sign-in pages themselves.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || typeof next !== "string") return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (/[\u0000-\u001f]/.test(next)) return null;
  let url: URL;
  try {
    url = new URL(next, "https://nutrichef.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "https://nutrichef.invalid") return null;
  if (url.pathname === "/welcome" || url.pathname === "/sign-in" || url.pathname.startsWith("/auth")) return null;
  return `${url.pathname}${url.search}`;
}

/**
 * Where to send someone right after they sign in: the page they were heading to, if they may open it,
 * otherwise the app of the role they used last. Professionals land in their dashboard, never the
 * customer profile.
 */
export function landingPath(opts: { next: string | null; activeRole: AppRole; roles: readonly AppRole[] }): string {
  const next = safeNextPath(opts.next);
  if (next) {
    const needed = roleForPath(new URL(next, "https://x.invalid").pathname);
    if (needed === "customer" || opts.roles.includes(needed)) return next;
  }
  const last = opts.activeRole === "customer" || opts.roles.includes(opts.activeRole) ? opts.activeRole : "customer";
  return ROLE_INFO[last].home;
}
