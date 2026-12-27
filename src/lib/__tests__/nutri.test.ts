import { describe, expect, it } from "vitest";
import {
  buildPlanDays,
  clashesWithAvoided,
  cleanAnswer,
  cleanEditedItems,
  cleanScan,
  dailyTarget,
  dayTotals,
  mentionsHealthCondition,
  mentionsUrgent,
  orderHref,
  percentOfTarget,
  readPlanDays,
  referralGoal,
  swapIndex,
  turnsLeftLine,
  type PlanCandidate,
} from "@/lib/nutri/core";
import type { HealthProfile } from "@/lib/onboarding/server";

const health = (over: Partial<HealthProfile> = {}): HealthProfile => ({
  goals: ["lose_weight"],
  avoidedFoods: [],
  age: 30,
  sex: "female",
  heightCm: 165,
  weightKg: 80,
  activityLevel: "light",
  onboardedAt: null,
  ...over,
});

describe("safety", () => {
  it("spots health conditions in the customer's words", () => {
    for (const q of ["My doctor said my blood sugar is high", "I have diabetes", "I'm pregnant, what can I eat?", "Is this ok with my BP medication?", "I have high blood pressure", "kidney disease diet"]) {
      expect(mentionsHealthCondition(q), q).toBe(true);
    }
    for (const q of ["Is garri okay if I'm trying to lose weight?", "How much protein is in moi moi?", "What should I eat now?"]) {
      expect(mentionsHealthCondition(q), q).toBe(false);
    }
  });

  it("refers to a dietitian even if the AI forgets", () => {
    const a = cleanAnswer({ reply: "Eat more vegetables.", tips: [], refer_to_dietitian: false, urgent: false }, "My blood sugar is high");
    expect(a.referToDietitian).toBe(true);
  });

  it("flags urgent words", () => {
    expect(mentionsUrgent("I have chest pain after eating")).toBe(true);
    expect(mentionsUrgent("I want to hurt myself")).toBe(true);
    expect(cleanAnswer({ reply: "x", tips: [], refer_to_dietitian: false, urgent: false }, "my throat is swelling").urgent).toBe(true);
    expect(mentionsUrgent("Plan my dinner")).toBe(false);
  });

  it("keeps a usable answer from odd AI output", () => {
    const a = cleanAnswer({ reply: "  Yes.  ", tips: ["a", 3, "", "b"] }, "hi");
    expect(a).toEqual({ reply: "Yes.", tips: ["a", "b"], referToDietitian: false, urgent: false });
    expect(cleanAnswer(null, "hi").reply).toMatch(/couldn't answer/);
  });

  it("points condition goals to the right dietitians", () => {
    expect(referralGoal(health({ goals: ["manage_blood_sugar"] }))).toBe("diabetes");
    expect(referralGoal(health({ goals: ["heart_health", "lose_weight"] }))).toBe("heart");
    expect(referralGoal(health())).toBeNull();
    expect(referralGoal(null)).toBeNull();
  });
});

describe("daily target", () => {
  it("uses Mifflin-St Jeor with activity and goal, rounded to 50", () => {
    // 10*80 + 6.25*165 - 5*30 - 161 = 1520.25; *1.375 = 2090.3; -500 = 1590 -> 1600
    expect(dailyTarget(health())).toBe(1600);
    expect(dailyTarget(health({ goals: ["build_muscle"], sex: "male" }))).toBe(2600); // 1686.25 * 1.375 + 300
  });

  it("has a floor and needs full details", () => {
    expect(dailyTarget(health({ weightKg: 45, heightCm: 150, age: 60 }))).toBe(1200);
    expect(dailyTarget(health({ age: null }))).toBeNull();
    expect(dailyTarget(health({ sex: "prefer_not_to_say" }))).toBeNull();
    expect(dailyTarget(health({ age: 15 }))).toBeNull();
    expect(dailyTarget(null)).toBeNull();
  });

  it("leaves condition goals to a dietitian", () => {
    expect(dailyTarget(health({ goals: ["manage_blood_sugar"] }))).toBeNull();
  });

  it("shows share of target", () => {
    expect(percentOfTarget(760, 1700)).toBe(45);
    expect(percentOfTarget(760, null)).toBeNull();
  });
});

describe("scan", () => {
  it("cleans the AI estimate", () => {
    const s = cleanScan({
      is_food: true,
      description: "Jollof rice and chicken",
      items: [
        { name: "Jollof rice", portion: "1.5 cups", calories: 380.4, protein_g: 7, carbs_g: 70, fat_g: 8 },
        { name: "", portion: "", calories: 10, protein_g: 0, carbs_g: 0, fat_g: 0 },
        { name: "Chicken", portion: "1 thigh", calories: -5, protein_g: 20, carbs_g: 0, fat_g: 9 },
      ],
      confidence: "weird",
      tip: "Swap plantain for salad",
    });
    expect(s.items).toHaveLength(2);
    expect(s.items[0].calories).toBe(380);
    expect(s.items[1].calories).toBe(0);
    expect(s.confidence).toBe("low");
    expect(s.isFood).toBe(true);
  });

  it("treats a photo with no items as not food", () => {
    expect(cleanScan({ is_food: true, items: [] }).isFood).toBe(false);
    expect(cleanScan({ is_food: false, items: [{ name: "x", calories: 1 }] }).items).toEqual([]);
  });

  it("cleans fixed items", () => {
    expect(cleanEditedItems([{ name: " Rice ", calories: "300" }, { name: "" }, "bad"])).toEqual([
      { name: "Rice", portion: "", calories: 300, protein: 0, carbs: 0, fat: 0 },
    ]);
    expect(cleanEditedItems("nope")).toEqual([]);
  });
});

describe("foods to avoid", () => {
  it("matches common words for each choice", () => {
    expect(clashesWithAvoided("Pepper soup with catfish", ["Seafood"])).toBe(true);
    expect(clashesWithAvoided("Egusi with crayfish", ["Seafood"])).toBe(true);
    expect(clashesWithAvoided("Jollof rice with chicken", ["Seafood", "Pork"])).toBe(false);
    expect(clashesWithAvoided("Groundnut soup", ["Nuts"])).toBe(true);
    expect(clashesWithAvoided("Okra soup", ["Okra"])).toBe(true);
    expect(clashesWithAvoided("Anything", ["Vegetarian only"])).toBe(false);
  });
});

describe("meal plans", () => {
  const dish = (id: string, over: Partial<PlanCandidate> = {}): PlanCandidate => ({
    id,
    name: `Dish ${id}`,
    kitchen: "Chef Amara",
    kitchenId: "c1",
    kitchenKind: "chef",
    calories: 400,
    protein: 20,
    price: 3000,
    category: null,
    about: "",
    ...over,
  });
  const candidates = [dish("a"), dish("b", { calories: null }), dish("v", { kitchenKind: "fruit_and_blend", kitchenId: "v1", price: 2500, calories: 180 })];

  it("keeps known dishes, uses DB calories and prices, and turns unknown ids into home ideas", () => {
    const days = buildPlanDays(
      {
        days: [
          {
            label: "Today",
            meals: [
              { slot: "breakfast", time: "8:00 AM", note: "", options: [{ dish_id: "a", name: "ignored", calories: 999 }, { dish_id: "a", name: "dup", calories: 1 }, { dish_id: "zzz", name: "Oats and banana", calories: 300 }] },
              { slot: "lunch", time: "1:00 PM", note: "", options: [{ dish_id: "b", name: "x", calories: 450 }] },
              { slot: "snack", time: "4:00 PM", note: "", options: [{ dish_id: "v", name: "x", calories: 1 }] },
              { slot: "brunch", time: "", note: "", options: [{ dish_id: "a", name: "x", calories: 1 }] },
              { slot: "dinner", time: "", note: "", options: [] },
            ],
          },
        ],
      },
      candidates,
    );
    expect(days).toHaveLength(1);
    const [breakfast, lunch, snack] = days[0].meals;
    expect(days[0].meals).toHaveLength(3);
    expect(breakfast.options.map((o) => o.name)).toEqual(["Dish a", "Oats and banana"]);
    expect(breakfast.options[0].calories).toBe(400);
    expect(breakfast.options[1]).toMatchObject({ dishId: null, kitchen: null, price: null, calories: 300 });
    expect(lunch.options[0].calories).toBe(450); // dish has none: AI estimate
    expect(orderHref(snack.options[0])).toBe("/fruit-and-blend/v1");
    expect(orderHref(breakfast.options[0])).toBe("/chefs/c1");
    expect(orderHref(breakfast.options[1])).toBeNull();

    expect(dayTotals(days[0])).toEqual({ calories: 1030, price: 8500, unknownCalories: false, orderable: 3 });
    expect(swapIndex(breakfast)).toBe(1);
    expect(swapIndex(lunch)).toBeNull();
  });

  it("caps a week at 7 days and reads stored plans back safely", () => {
    const meal = { slot: "lunch", time: "", note: "", options: [{ dish_id: "a", name: "x", calories: 1 }] };
    const days = buildPlanDays({ days: Array.from({ length: 9 }, () => ({ label: "", meals: [meal] })) }, candidates);
    expect(days).toHaveLength(7);
    expect(days[2].label).toBe("Day 3");
    const stored = JSON.parse(JSON.stringify(days));
    stored[0].meals[0].chosen = 5;
    stored[1].meals.push({ slot: "lunch", options: [] });
    const back = readPlanDays(stored);
    expect(back[0].meals[0].chosen).toBe(0);
    expect(back[1].meals).toHaveLength(1);
    expect(readPlanDays("x")).toEqual([]);
  });
});

describe("turns left", () => {
  it("only speaks up near the limit", () => {
    expect(turnsLeftLine(30, 2)).toBeNull();
    expect(turnsLeftLine(30, 27)).toBe("3 Nutri messages left today");
    expect(turnsLeftLine(30, 29)).toBe("1 Nutri message left today");
    expect(turnsLeftLine(30, 31)).toMatch(/No Nutri messages left/);
  });
});
