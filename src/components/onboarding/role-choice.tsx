import type { ReactNode } from "react";
import { Bike, ChefHat, ChevronRight, CupSoda, Stethoscope, Utensils, type LucideIcon } from "lucide-react";
import { chooseEatWell, chooseWorkRole } from "@/lib/onboarding/actions";
import type { ApplicableRole } from "@/lib/roles";
import { StepBars } from "@/components/ui/progress";
import { SectionLabel } from "@/components/ui/card";

const WORK: { role: ApplicableRole; title: string; detail: string; Icon: LucideIcon }[] = [
  { role: "chef", title: "Cook as a chef", detail: "Sell your meals from your own kitchen", Icon: ChefHat },
  { role: "fruit_and_blend", title: "Sell fruit & blends", detail: "Smoothies, juices and fruit bowls", Icon: CupSoda },
  { role: "rider", title: "Deliver as a rider", detail: "Earn on your own schedule", Icon: Bike },
  { role: "dietitian", title: "Consult as a dietitian", detail: "Licensed dietitians only", Icon: Stethoscope },
];

/** Onboarding · "How will you use NutriChef?" */
export function RoleChoice({ next }: { next: string | null }) {
  return (
    <main className="flex flex-1 flex-col px-5 pt-5 pb-10">
      <StepBars total={2} current={1} />
      <h1 className="mt-6 text-[28px] leading-tight font-extrabold tracking-[-0.01em] text-ink">How will you use NutriChef?</h1>
      <p className="mt-2 text-[15px] text-muted">You can always order food. Add a work role now or later from your profile.</p>

      <form action={chooseEatWell.bind(null, next)} className="mt-6">
        <OptionButton
          tone="primary"
          Icon={Utensils}
          title="I want to eat well"
          detail="Order meals, blends and book dietitians"
        />
      </form>

      <SectionLabel className="mt-7 mb-3">Or work with us</SectionLabel>
      <ul className="flex flex-col gap-3">
        {WORK.map(({ role, title, detail, Icon }) => (
          <li key={role}>
            <form action={chooseWorkRole.bind(null, role)}>
              <OptionButton tone="work" Icon={Icon} title={title} detail={detail} />
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}

function OptionButton({ tone, Icon, title, detail }: { tone: "primary" | "work"; Icon: LucideIcon; title: string; detail: ReactNode }) {
  return (
    <button
      type="submit"
      className={
        "flex w-full items-center gap-3.5 rounded-card-lg p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 " +
        (tone === "primary" ? "border-2 border-primary bg-mint/50 hover:bg-mint" : "border border-border bg-card hover:bg-background")
      }
    >
      <span
        aria-hidden
        className={
          "flex size-11 shrink-0 items-center justify-center rounded-button [&>svg]:size-5 " +
          (tone === "primary" ? "bg-primary text-white" : "bg-orange-soft text-orange")
        }
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-ink">{title}</span>
        <span className="block text-[13px] text-muted">{detail}</span>
      </span>
      {tone === "primary" ? <ChevronRight className="size-5 shrink-0 text-ink" aria-hidden /> : null}
    </button>
  );
}
