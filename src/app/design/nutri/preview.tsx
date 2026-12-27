"use client";

import Link from "next/link";
import type { DietitianSummary } from "@/lib/consultations/server";
import type { FoodScan, NutriMessage, NutriPlan } from "@/lib/nutri/server";
import { NutriChat } from "@/components/nutri/nutri-chat";
import { NutriHeader } from "@/components/nutri/parts";
import { PlanView, type PlanActions } from "@/components/nutri/plan-view";
import { ScanView, type ScanActions } from "@/components/nutri/scan-view";

import { SCREENS, type Screen } from "./screens";

const wait = () => new Promise<{ ok: true }>((r) => setTimeout(() => r({ ok: true }), 600));
const scanActions: ScanActions = { scan: async () => ({ ok: true, scanId: null, message: "Preview only: no AI call." }), log: wait, fix: wait, ask: wait };
const planActions: PlanActions = { make: wait, swap: wait };

const at = (lagos: string) => new Date(`${lagos}+01:00`).toISOString();
const id = (n: number) => `7a8b9cad-becf-4d01-8b23-${String(n).padStart(12, "0")}`;

const dietitian: DietitianSummary = {
  id: id(90),
  name: "Ngozi Okafor",
  title: "Ngozi Okafor, RD",
  specialtyLine: "Diabetes care · Weight management",
  photoUrl: null,
  experienceYears: 8,
  languages: ["English", "Igbo"],
  rating: 4.9,
  reviewCount: 41,
  durationMins: 30,
  fee: 7500,
  acceptingBookings: true,
};

const msg = (n: number, role: "user" | "assistant", content: string, extra: Partial<NutriMessage> = {}): NutriMessage => ({
  id: id(n),
  role,
  kind: "text",
  content,
  reply: content,
  tips: [],
  referToDietitian: false,
  urgent: false,
  linkId: null,
  createdAt: at(`2026-12-18T09:0${n}:00`),
  ...extra,
});

const askMessages: NutriMessage[] = [
  msg(1, "user", "Is garri okay if I'm trying to lose weight?"),
  msg(2, "assistant", "In small amounts, yes. Garri is mostly starch, so keep it to about a fist-sized portion, pair it with a protein-rich soup like egusi with chicken, and skip the sugar if you drink it."),
  msg(3, "user", "My doctor said my blood sugar is high. What should I eat?", { referToDietitian: true }),
  msg(4, "assistant", "Thanks for telling me. Some general tips that help many people:", {
    tips: ["Choose unripe plantain, beans and ofada over white rice", "Add vegetables to every meal", "Swap soft drinks and sweet zobo for water"],
    referToDietitian: true,
  }),
];

const scan: FoodScan = {
  id: id(20),
  description: "I can see jollof rice, fried plantain and a grilled chicken thigh.",
  items: [
    { name: "Jollof rice", portion: "about 1.5 cups", calories: 380, protein: 7, carbs: 70, fat: 8 },
    { name: "Fried plantain", portion: "about 6 slices", calories: 200, protein: 1, carbs: 32, fat: 8 },
    { name: "Grilled chicken thigh", portion: "1 piece, skin on", calories: 180, protein: 20, carbs: 0, fat: 11 },
  ],
  totalCalories: 760,
  confidence: "medium",
  tip: "For your weight-loss goal: swap the plantain for a side salad to save about 170 kcal.",
  edited: false,
  loggedAt: null,
  createdAt: at("2026-12-18T13:05:00"),
};
const earlier: FoodScan = { ...scan, id: id(21), items: [{ name: "Moi moi", portion: "1 wrap", calories: 250, protein: 12, carbs: 25, fat: 10 }, { name: "Pap", portion: "1 cup", calories: 160, protein: 2, carbs: 36, fat: 1 }], totalCalories: 410, loggedAt: at("2026-12-18T08:20:00"), createdAt: at("2026-12-18T08:15:00") };

const opt = (name: string, kitchen: string | null, calories: number, price: number | null, kind: "chef" | "fruit_and_blend" = "chef") => ({
  dishId: kitchen ? id(name.length + 40) : null,
  name,
  kitchen,
  kitchenId: kitchen ? id(kind === "chef" ? 60 : 61) : null,
  kitchenKind: kitchen ? kind : null,
  calories,
  price,
});

const today = {
  label: "Today",
  meals: [
    { slot: "breakfast" as const, time: "8:00 AM", note: "", chosen: 0, options: [opt("Moi moi & pap bowl", "Chef Amara Obi", 410, 2800), opt("Akara & oat pap", "Chef Amara Obi", 390, 2500)] },
    { slot: "lunch" as const, time: "1:00 PM", note: "", chosen: 0, options: [opt("Jollof rice & grilled chicken, salad instead of plantain", "Chef Amara Obi", 450, 4500), opt("Ofada rice & ayamase (light oil)", "Chef Zainab Yusuf", 520, 5000)] },
    { slot: "snack" as const, time: "4:00 PM", note: "", chosen: 0, options: [opt("Tropical green smoothie", "Fresh Press Blends", 180, 2500, "fruit_and_blend")] },
    { slot: "dinner" as const, time: "7:30 PM", note: "", chosen: 0, options: [opt("Beans & plantain porridge", "Chef Zainab Yusuf", 560, 3800), opt("Vegetable soup with small eba", null, 500, null)] },
  ],
};
const plan: NutriPlan = { id: id(30), title: "Today's plan", intro: "Here's today, built for weight loss and with no seafood. Every meal can be ordered from NutriChef chefs.", days: [today], createdAt: at("2026-12-18T09:00:00") };
const weekPlan: NutriPlan = { ...plan, days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((label) => ({ ...today, label })) };

const welcome = { firstName: "David", goals: "Lose weight, Eat healthier", avoided: "Seafood", target: 1700 };

export function NutriPreview({ screen }: { screen: Screen }) {
  const nav = (
    <nav className="flex flex-wrap gap-x-3 gap-y-1 bg-card px-5 pt-3 pb-2 text-xs font-bold text-primary" aria-label="Preview screens">
      {SCREENS.map((s) => (
        <Link key={s} href={`/design/nutri?screen=${s}`} className={s === screen ? "underline" : ""}>
          {s}
        </Link>
      ))}
    </nav>
  );
  const isScan = screen.startsWith("scan");
  const isPlan = screen.startsWith("plan");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-1 flex-col">
      {nav}
      <NutriHeader subtitle={isScan ? "Calorie scan" : isPlan ? "Meal plan" : "Your AI food guide · replies in seconds"} backHref="/design/nutri" close={!isScan && !isPlan} />
      {isScan ? (
        <ScanView scan={screen === "scan" ? scan : null} recent={screen === "scan" ? [scan, earlier] : []} loggedToday={screen === "scan" ? 410 : 0} target={1700} turnsLine={null} canAsk actions={scanActions} />
      ) : isPlan ? (
        <PlanView plan={screen === "plan" ? plan : screen === "plan-week" ? weekPlan : null} turnsLine={null} canAsk dietitian={dietitian} conditionGoal={null} actions={planActions} />
      ) : (
        <NutriChat
          welcome={screen === "no-goals" ? { firstName: "David", goals: null, avoided: null, target: null } : screen === "condition" ? { ...welcome, goals: "Manage blood sugar", target: null } : welcome}
          messages={screen === "ask" ? askMessages : []}
          dietitian={dietitian}
          conditionGoal={screen === "condition" ? "diabetes" : null}
          turnsLine={screen === "limit" ? "No Nutri messages left today. They reset at midnight." : null}
          canAsk={screen !== "limit"}
          action={wait}
        />
      )}
    </main>
  );
}
