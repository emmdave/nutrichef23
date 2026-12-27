import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { landingPath, safeNextPath } from "@/lib/auth/redirects";
import { needsOnboarding } from "@/lib/onboarding/core";
import { onboardingCompletedAt } from "@/lib/onboarding/server";

// After any sign-in: a new customer goes through onboarding first ("How will you use NutriChef?").
// Otherwise open the page the person was heading to if they may see it, else the app of the role
// they used last (a chef lands on Chef · Today, not the customer app).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/sign-in", origin));

  const next = searchParams.get("next");
  if (needsOnboarding({ completedAt: await onboardingCompletedAt(session.userId), roles: session.roles })) {
    const onboarding = new URL("/onboarding", origin);
    const safe = safeNextPath(next);
    if (safe) onboarding.searchParams.set("next", safe);
    return NextResponse.redirect(onboarding);
  }

  const path = landingPath({ next, activeRole: session.activeRole, roles: session.roles });
  return NextResponse.redirect(new URL(path, origin));
}
