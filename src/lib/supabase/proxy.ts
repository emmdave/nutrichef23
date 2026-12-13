import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabasePublishableKey, supabaseUrl } from "./env";
import { isPublicPath } from "@/lib/auth/redirects";

// Runs before every page request:
// 1. refreshes the Supabase session cookie so Server Components see a valid signed-in user;
// 2. sends signed-out visitors to Welcome / Sign in, and signed-in people away from those pages.
// This is only a first gate. Role checks happen on the server in each page (see lib/auth/session.ts).
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!supabaseUrl || !supabasePublishableKey) return response;

  const supabase = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  // Server Action posts and prefetches keep their normal response; pages do their own checks.
  if (request.method !== "GET") return response;

  if (!signedIn && !isPublicPath(pathname)) {
    const target = request.nextUrl.clone();
    target.search = "";
    if (pathname === "/") {
      target.pathname = "/welcome";
    } else {
      target.pathname = "/sign-in";
      target.searchParams.set("next", `${pathname}${search}`);
    }
    return redirectKeepingCookies(target, response);
  }

  if (signedIn && (pathname === "/welcome" || pathname === "/sign-in")) {
    const target = request.nextUrl.clone();
    target.pathname = "/auth/continue";
    return redirectKeepingCookies(target, response);
  }

  return response;
}

// A redirect must carry any refreshed session cookies, or the person is signed out on arrival.
function redirectKeepingCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}
