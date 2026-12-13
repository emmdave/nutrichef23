import { Suspense } from "react";
import { ChefHat, Salad, Stethoscope } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { RoleScreen } from "@/components/auth/role-screen";
import { displayName } from "@/components/auth/account-card";

// Temporary home screen: proves sign-in and the database work. The real Home screen is a later task.
export default function Home() {
  return (
    <RoleScreen role="customer">
      <HomeBody />
    </RoleScreen>
  );
}

async function HomeBody() {
  const session = await getSession();
  const name = session ? displayName(session).split(" ")[0] : null;
  return (
    <main className="flex-1 px-5 py-8">
      <p className="text-sm font-medium text-muted">NutriChef</p>
      <h1 className="mt-1 text-2xl font-bold text-ink">{name ? `Hello, ${name}` : "Welcome"}</h1>
      <p className="mt-1 text-sm text-muted">Fresh meals, real chefs, expert nutrition.</p>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          { label: "Chefs", Icon: ChefHat },
          { label: "Fruit & Blend", Icon: Salad },
          { label: "Dietitians", Icon: Stethoscope },
        ].map(({ label, Icon }) => (
          <div key={label} className="flex flex-col items-center gap-2 rounded-card border border-border bg-card p-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-mint text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="text-xs font-semibold">{label}</span>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-base font-bold">Verified chefs</h2>
      <Suspense fallback={<ChefListSkeleton />}>
        <ChefList />
      </Suspense>
    </main>
  );
}

async function ChefList() {
  const supabase = await createClient();
  const { data: chefs, error } = await supabase
    .from("chef_profiles")
    .select("id, full_name, kitchen_name, cuisine, city")
    .order("full_name")
    .limit(20);

  if (error) {
    return (
      <p className="mt-3 rounded-card bg-orange-soft p-4 text-sm text-orange">
        Couldn&apos;t load chefs right now. Please try again shortly.
      </p>
    );
  }
  if (!chefs?.length) {
    return (
      <p className="mt-3 rounded-card border border-border bg-card p-4 text-sm text-muted">
        No verified chefs yet. Chefs appear here once their application is approved.
      </p>
    );
  }
  return (
    <ul className="mt-3 space-y-3">
      {chefs.map((chef) => (
        <li key={chef.id} className="rounded-card border border-border bg-card p-4">
          <p className="font-semibold">{chef.kitchen_name ?? chef.full_name}</p>
          <p className="text-sm text-muted">{[chef.cuisine, chef.city].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ul>
  );
}

function ChefListSkeleton() {
  return (
    <ul className="mt-3 space-y-3" aria-busy="true" aria-label="Loading chefs">
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-[72px] animate-pulse rounded-card border border-border bg-card" />
      ))}
    </ul>
  );
}
