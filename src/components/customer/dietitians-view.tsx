import Link from "next/link";
import { SearchX, Stethoscope } from "lucide-react";
import { GOALS } from "@/lib/consultations/core";
import type { DietitianSummary } from "@/lib/consultations/server";
import { ButtonLink } from "@/components/ui/button";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { TopBar } from "@/components/ui/top-bar";
import { DietitianCard } from "./dietitian-card";

/**
 * "Book a dietitian", step one: goal chips and the verified dietitians who match. Tapping a card
 * opens their times. With no goal chosen, everyone is shown.
 */
export function DietitiansView({ dietitians, goal }: { dietitians: DietitianSummary[]; goal: string | null }) {
  return (
    <main className="flex flex-1 flex-col pb-10">
      <TopBar title="Book a dietitian" backHref="/" />
      <div className="flex flex-col gap-4 px-5">
        <ChipRow label="What do you need help with?">
          <ChipLink href="/dietitians" selected={!goal}>
            All
          </ChipLink>
          {GOALS.map((g) => (
            <ChipLink key={g.slug} href={`/dietitians?goal=${g.slug}`} selected={goal === g.slug}>
              {g.label}
            </ChipLink>
          ))}
        </ChipRow>

        {dietitians.length ? (
          <ul className="flex flex-col gap-3" aria-label="Dietitians">
            {dietitians.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/dietitians/${d.id}`}
                  className="block rounded-card-lg outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <DietitianCard
                    dietitian={d}
                    footer={
                      <span className="text-[13px] font-bold text-primary">
                        {d.acceptingBookings && d.fee !== null ? "See available times" : "Not taking bookings right now"}
                      </span>
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : goal ? (
          <EmptyState
            Icon={SearchX}
            title="No dietitians for this yet"
            actions={
              <ButtonLink href="/dietitians" block>
                See all dietitians
              </ButtonLink>
            }
          >
            None of our verified dietitians list this area yet.
          </EmptyState>
        ) : (
          <EmptyState Icon={Stethoscope} title="No dietitians yet">
            Licensed dietitians appear here once we&apos;ve checked their licence. Please check back soon.
          </EmptyState>
        )}
      </div>
    </main>
  );
}
