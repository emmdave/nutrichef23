import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarDays,
  ChefHat,
  CreditCard,
  CupSoda,
  Heart,
  Leaf,
  Lock,
  MapPin,
  Navigation,
  Plus,
  ScanLine,
  ShoppingBag,
  Stethoscope,
  UtensilsCrossed,
  Bike,
  Zap,
} from "lucide-react";
import { formatNaira } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { Badge, CountBadge, NotifyDot, Tag } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Card, HeroCard, SectionHeader, SectionLabel } from "@/components/ui/card";
import { ChatBubble, ChatDivider, ChatThread } from "@/components/ui/chat";
import { ActionPill, ServiceTile } from "@/components/ui/chip";
import { Checkbox, ChoiceCard, Switch } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { IconTile, ListGroup, ListRow, TransactionRow } from "@/components/ui/list";
import { ProgressBar, StepBars } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { InlineStat, KpiCard, StatCard, StatRow } from "@/components/ui/stat";
import { DataTable, Td, Th, Tr } from "@/components/ui/table";
import { Timeline } from "@/components/ui/timeline";
import { TopBar } from "@/components/ui/top-bar";
import { InteractiveDemos } from "./interactive";

export const metadata: Metadata = { title: "Design components · NutriChef" };

/**
 * Developer preview of the shared components, with sample data from the design canvas.
 * Not part of the app: it returns 404 in production builds.
 */
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em]">NutriChef components</h1>
      <p className="mt-1 text-sm text-muted">
        Shared pieces from the design canvas. Files live in <code>src/components/ui</code>. Development only.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <Column title="Buttons">
          <div className="flex flex-col gap-3">
            <Button size="xl" block icon={<Lock className="size-4" aria-hidden />}>
              Pay {formatNaira(11200)}
            </Button>
            <div className="grid grid-cols-[1fr_2fr] gap-3">
              <Button variant="secondary" size="xl">
                Decline
              </Button>
              <Button size="xl">Accept delivery</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="md">Accept</Button>
              <Button size="md" variant="secondary">
                Ready
              </Button>
              <Button size="md" variant="dark" icon={<Navigation className="size-4" aria-hidden />}>
                Navigate
              </Button>
              <Button size="md" variant="danger">
                Reject
              </Button>
              <Button size="md" variant="ghost">
                Edit my application
              </Button>
              <Button size="sm">Approve</Button>
              <Button size="sm" variant="secondary">
                Hold
              </Button>
              <Button size="md" loading>
                Saving
              </Button>
            </div>
            <div className="rounded-card-lg bg-forest p-4">
              <Button variant="accent" size="xl" block>
                Get started
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <IconButton label="Notifications">
                <Bell className="size-5" aria-hidden />
                <NotifyDot className="top-2.5 right-[11px]" label="New notifications" />
              </IconButton>
              <IconButton label="Cart">
                <ShoppingBag className="size-5" aria-hidden />
                <CountBadge count={2} label="2 items in cart" className="absolute -top-1 -right-1" />
              </IconButton>
              <IconButton label="Save chef" tone="plain">
                <Heart className="size-5" aria-hidden />
              </IconButton>
              <IconButton label="Add to cart" tone="primary" size="sm">
                <Plus className="size-5" aria-hidden />
              </IconButton>
              <ButtonLink href="/design" variant="link">
                See all
              </ButtonLink>
            </div>
          </div>
        </Column>

        <Column title="Fields">
          <div className="flex flex-col gap-4">
            <SearchField label="Search" placeholder="Search meals, chefs or dietitians" />
            <TextField label="Phone number" prefix="+234" inputMode="tel" placeholder="801 234 5678" />
            <TextField label="Delivery fee" prefix="₦" defaultValue="1,000" hint="Charged once per order." />
            <TextField label="Chef commission" suffix="%" defaultValue="10" error="Enter a number from 0 to 50." />
            <SelectField label="Delivery radius" defaultValue="5">
              <option value="3">3 km</option>
              <option value="5">5 km</option>
              <option value="10">10 km</option>
            </SelectField>
            <TextAreaField label="Note to applicant" placeholder="E.g. Please upload a clearer photo of your cooking area" />
          </div>
        </Column>

        <Column title="Selection">
          <div className="flex flex-col gap-3">
            <SectionLabel as="p">Payment</SectionLabel>
            <ChoiceCard name="pay" defaultChecked label="Card" trailing="via Monnify" />
            <ChoiceCard name="pay" label="Bank transfer" />
            <Card className="flex flex-col gap-3">
              <Switch label="You're open for orders" description="Customers near Lekki can order now" defaultChecked />
              <Switch label="Ofada sauce & plantain" description="Sold out today" />
            </Card>
            <Checkbox label="ID is clear and matches the applicant" defaultChecked />
            <Checkbox label="Kitchen looks clean and safe for food prep" />
          </div>
        </Column>

        <Column title="Tabs, chips, steppers, codes">
          <InteractiveDemos />
        </Column>

        <Column title="Badges, tags, banners">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Badge tone="success" dot>
                Open
              </Badge>
              <Badge tone="success">On the way</Badge>
              <Badge tone="warning">Preparing · 12 min left</Badge>
              <Badge tone="attention">Awaiting chef · 6 min</Badge>
              <Badge tone="danger">No rider found</Badge>
              <Badge tone="info">Viewed document</Badge>
              <Badge tone="neutral">4 offers sent</Badge>
              <Tag>620 kcal</Tag>
              <Tag tone="attention">Oldest</Tag>
            </div>
            <Banner tone="attention" title="Health certificate expires in 12 days." action={<Button size="sm" className="bg-[#9a3412] hover:bg-[#9a3412]/90">Renew</Button>}>
              Upload a new one to stay visible.
            </Banner>
            <Banner tone="attention" title="Busy area: Victoria Island" href="/design" icon={<Zap />}>
              Lots of lunch orders right now
            </Banner>
            <Banner tone="tip">Dishes with calories and a clear photo get more orders. Add them to every item.</Banner>
            <Banner tone="danger" role="alert">
              Couldn&apos;t load chefs right now. Please try again shortly.
            </Banner>
          </div>
        </Column>

        <Column title="Headers and cards">
          <div className="-mx-5 flex flex-col gap-4">
            <TopBar title="Checkout" backHref="/design" />
            <TopBar
              title="[Patient name]"
              subtitle="Session live · 22 min left"
              backHref="/design"
              leading={<Avatar name="Patient" tone="mint" />}
            />
            <div className="flex flex-col gap-4 px-5">
              <HeroCard
                eyebrow="Nutrition"
                title="Talk to a verified dietitian"
                aside={<Leaf className="size-9" />}
                actions={
                  <ButtonLink href="/design" size="md" variant="secondary" className="rounded-full border-0">
                    Book a session
                  </ButtonLink>
                }
              >
                A meal plan built around your goals, then order it from our chefs.
              </HeroCard>
              <HeroCard tone="dark" title={<span className="text-[32px]">{formatNaira(48600)}</span>} eyebrow="Available to withdraw">
                <div className="mt-2 flex gap-3 border-t border-white/15 pt-3 text-white">
                  <InlineStat value="[0]" label="Trips this week" />
                  <InlineStat value="[0] km" label="Distance" />
                  <InlineStat value="₦[0]" label="Tips" />
                </div>
              </HeroCard>
              <SectionHeader title="Top chefs near you" action={{ label: "See all", href: "/design" }} />
              <StatRow>
                <StatCard value="₦[0]" label="Earned today" />
                <StatCard value="[0]" label="Orders today" />
                <StatCard value="4.9" label="Rating" />
              </StatRow>
              <Card tone="attention" className="flex flex-col gap-3">
                <div className="flex justify-between text-[13px] text-muted">
                  <span>#NC-1043 · [Customer]</span>
                  <span>2.1 km away</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary">Decline</Button>
                  <Button>Accept · {formatNaira(10100)}</Button>
                </div>
              </Card>
              <div className="grid grid-cols-4 gap-2">
                <ServiceTile href="/design" icon={<UtensilsCrossed />} label="Meals" />
                <ServiceTile href="/design" icon={<ChefHat />} label="Chefs" />
                <ServiceTile href="/design" icon={<CupSoda />} label="Fruit & Blend" />
                <ServiceTile href="/design" icon={<Stethoscope />} label="Dietitians" />
              </div>
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
                <ActionPill href="/design" icon={<ScanLine />}>
                  Calorie scan
                </ActionPill>
                <ActionPill href="/design" icon={<CalendarDays />}>
                  Meal plan
                </ActionPill>
                <ActionPill href="/design" icon={<Bike />}>
                  Track order
                </ActionPill>
              </div>
            </div>
          </div>
        </Column>

        <Column title="Lists">
          <div className="flex flex-col gap-3">
            <SectionLabel>Account</SectionLabel>
            <ListGroup>
              <ListRow href="/design" leading={<IconTile><MapPin /></IconTile>} title="Saved addresses" />
              <ListRow href="/design" leading={<IconTile><CreditCard /></IconTile>} title="Payment methods" />
              <ListRow href="/design" leading={<IconTile tone="attention"><ChefHat /></IconTile>} title="Become a chef" />
            </ListGroup>
            <ListGroup>
              <ListRow title="Opening hours" trailing="Mon–Sat, 10am–8pm" />
              <ListRow title="Food handler's health certificate" trailing={<Badge tone="attention">Expiring</Badge>} />
              <ListRow href="/design" leading={<Avatar name="Amara Obi" />} title="Chef Amara Obi" subtitle="Nigerian · Local · Lekki" />
            </ListGroup>
            <Card>
              <ul>
                <TransactionRow direction="in" icon={<ArrowUp />} title="Order #NC-1039" subtitle="Today · after 10% fee" amount={formatNaira(8730, { sign: true })} />
                <TransactionRow direction="out" icon={<ArrowDown />} title="Withdrawal to bank" subtitle="Mon · Paid" amount={formatNaira(-40000)} />
              </ul>
            </Card>
          </div>
        </Column>

        <Column title="Progress, timeline, chat">
          <div className="flex flex-col gap-5">
            <StepBars total={3} current={2} labels={["Details", "Documents", "Review"]} />
            <div className="flex flex-col gap-2">
              <ProgressBar label="Pineapple stock" value={3} max={30} />
              <ProgressBar label="Mango stock" value={14} max={20} />
              <ProgressBar label="Strawberries stock" value={0} max={20} />
            </div>
            <Timeline
              steps={[
                { title: "Order confirmed", detail: "Chef Amara accepted your order", state: "done" },
                { title: "Meal prepared", detail: "Packed fresh and sealed", state: "done" },
                { title: "Picked up by rider", detail: "Heading to Lekki Phase 1", state: "current" },
                { title: "Delivered", state: "upcoming" },
              ]}
            />
            <ChatThread>
              <ChatDivider>Today, 11:30 AM</ChatDivider>
              <ChatBubble from="in" time="11:31">
                Good morning! I followed the plan but I&apos;m still snacking late at night.
              </ChatBubble>
              <ChatBubble from="out" time="11:32">
                That&apos;s common in week 3. What time is your last meal?
              </ChatBubble>
            </ChatThread>
          </div>
        </Column>

        <Column title="Empty and loading">
          <div className="flex flex-col gap-3">
            <EmptyState Icon={UtensilsCrossed} title="No orders yet" actions={<ButtonLink href="/design" block>Find a chef</ButtonLink>}>
              Your orders show up here once you place one.
            </EmptyState>
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-20 rounded-card" />
          </div>
        </Column>
      </div>

      <section className="mt-12">
        <h2 className="mb-4 text-lg font-extrabold">Admin</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="Waiting for approval" value="[0]" />
          <KpiCard label="Amount waiting" value="₦[0]" />
          <KpiCard label="Paid this week" value="₦[0]" />
          <KpiCard label="Failed transfers" value="[0]" tone="danger" />
        </div>
        <Card padding="none" className="mt-4">
          <DataTable label="Payouts waiting">
            <thead>
              <tr>
                <Th>Payee</Th>
                <Th>Role</Th>
                <Th>Amount</Th>
                <Th>Ledger check</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              <Tr highlight="selected">
                <Td className="font-bold">Amara&apos;s Kitchen</Td>
                <Td>Chef</Td>
                <Td className="font-bold">{formatNaira(48600)}</Td>
                <Td>
                  <Badge tone="success">Matches earnings</Badge>
                </Td>
                <Td className="flex gap-2">
                  <Button size="sm">Approve</Button>
                  <Button size="sm" variant="secondary">
                    Hold
                  </Button>
                </Td>
              </Tr>
              <Tr highlight="attention">
                <Td className="font-bold">[Vendor name] Blends</Td>
                <Td>Vendor</Td>
                <Td className="font-bold">₦[0]</Td>
                <Td>
                  <Badge tone="attention">More than balance</Badge>
                </Td>
                <Td>
                  <Button size="sm" variant="secondary">
                    Investigate
                  </Button>
                </Td>
              </Tr>
            </tbody>
          </DataTable>
        </Card>
      </section>
    </main>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="w-full min-w-0 max-w-[390px]">
      <h2 className="mb-4 text-xs font-bold tracking-[0.06em] text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
