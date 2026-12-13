import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { landingPath } from "@/lib/auth/redirects";

// After any sign-in: open the page the person was heading to if they may see it,
// otherwise the app of the role they used last (a chef lands on Chef · Today, not the customer app).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/sign-in", origin));

  const path = landingPath({ next: searchParams.get("next"), activeRole: session.activeRole, roles: session.roles });
  return NextResponse.redirect(new URL(path, origin));
}
