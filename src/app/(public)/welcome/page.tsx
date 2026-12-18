import { Suspense } from "react";
import Link from "next/link";
import { Leaf, ShieldCheck, Stethoscope } from "lucide-react";

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <main className="flex flex-1 flex-col bg-welcome text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-6 pb-8">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-input bg-bright-green text-welcome">
            <Leaf className="size-5" aria-hidden />
          </span>
          <span className="text-lg font-bold">NutriChef</span>
        </div>
        <Suspense fallback={null}>
          <DeletedNotice searchParams={searchParams} />
        </Suspense>

        <div aria-hidden className="relative mt-6 h-[250px] overflow-hidden rounded-card-lg bg-welcome-card">
          <span className="absolute top-[38px] left-6 size-[150px] rounded-full bg-[#e5d5c0]" />
          <span className="absolute top-[52px] right-6 size-[110px] rounded-full bg-[#f59e0b]" />
          <span className="absolute top-[136px] left-[120px] size-[92px] rounded-full bg-bright-green" />
        </div>

        <h1 className="mt-8 text-[34px] leading-[1.1] font-extrabold">
          Good food.
          <br />
          Better living.
        </h1>
        <p className="mt-3 text-[17px] leading-relaxed text-white/80">
          Home-cooked meals from verified Lagos chefs, fresh blends, and dietitians who plan around you.
        </p>

        <ul className="mt-6 space-y-3 text-[15px]">
          <li className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-input bg-welcome-card text-bright-green">
              <ShieldCheck className="size-[18px]" aria-hidden />
            </span>
            Every chef and kitchen is verified
          </li>
          <li className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-input bg-welcome-card text-bright-green">
              <Stethoscope className="size-[18px]" aria-hidden />
            </span>
            Calories on every dish, dietitians on call
          </li>
        </ul>

        <div className="mt-auto space-y-2 pt-10">
          <Link
            href="/sign-in?new=1"
            className="flex min-h-14 items-center justify-center rounded-input bg-bright-green text-base font-bold text-welcome outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-welcome"
          >
            Get started
          </Link>
          <Link
            href="/sign-in"
            className="flex min-h-12 items-center justify-center text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            I already have an account
          </Link>
        </div>
      </div>
    </main>
  );
}

/** Shown once after Delete account. */
async function DeletedNotice({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const { deleted } = await searchParams;
  if (deleted !== "1") return null;
  return (
    <p role="status" className="mt-5 rounded-input bg-welcome-card px-4 py-3 text-sm text-white">
      Your account has been deleted. Thank you for using NutriChef.
    </p>
  );
}
