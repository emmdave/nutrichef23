import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/redirects";

// Where Google sign-in and email sign-in links return to. Exchanges the one-time code for a
// session cookie, then hands over to /auth/continue to pick the right app.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const supabase = await createClient();

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  if (!ok) {
    const failed = new URL("/sign-in", origin);
    failed.searchParams.set("error", "link");
    if (next) failed.searchParams.set("next", next);
    return NextResponse.redirect(failed);
  }

  const onward = new URL("/auth/continue", origin);
  if (next) onward.searchParams.set("next", next);
  return NextResponse.redirect(onward);
}
