import { RoleScreen } from "@/components/auth/role-screen";
import { NutriChat } from "@/components/nutri/nutri-chat";
import { NutriHeader } from "@/components/nutri/parts";
import { checkAccess } from "@/lib/auth/session";
import { loadNutriBasics } from "@/lib/nutri/basics";
import { listNutriMessages } from "@/lib/nutri/server";
import { firstName } from "@/lib/onboarding/core";
import { createClient } from "@/lib/supabase/server";

// Customer · Nutri (canvas: Nutri welcome + Ask Nutri a question). Private to the person: no admin,
// support or dietitian reads this chat.
export default function NutriPage() {
  return (
    <RoleScreen role="customer">
      <Nutri />
    </RoleScreen>
  );
}

async function Nutri() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const supabase = await createClient();
  const [basics, messages, profile] = await Promise.all([
    loadNutriBasics(userId),
    listNutriMessages(userId),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <NutriHeader subtitle="Your AI food guide · replies in seconds" backHref="/" close />
      <NutriChat
        welcome={{
          firstName: firstName(profile.data?.full_name),
          goals: basics.goalsLine,
          avoided: basics.health ? basics.health.avoidedFoods.join(", ") : null,
          target: basics.target,
        }}
        messages={messages}
        dietitian={basics.dietitian}
        conditionGoal={basics.conditionGoal}
        turnsLine={basics.turnsLine}
        canAsk={basics.canAsk}
      />
    </main>
  );
}
