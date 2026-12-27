// Fruit & Blend rules shared by the customer shop, the vendor dashboard and their Server Actions:
// build-your-own blends, ingredient stock levels and the vendor's product forms. Pure, so unit
// tested. The database (place_order, confirm_order_payment) applies the same rules for real.

export const INGREDIENT_KINDS = ["base", "fruit", "boost", "other"] as const;
export type IngredientKind = (typeof INGREDIENT_KINDS)[number];

export const KIND_LABEL: Record<IngredientKind, string> = {
  base: "Base",
  fruit: "Fruit",
  boost: "Boost",
  other: "Other (not in build your own)",
};

export const MAX_FRUITS = 4;

// Build your own ----------------------------------------------------------------------------------

export type BlendIngredient = {
  id: string;
  name: string;
  kind: IngredientKind;
  extraPrice: number;
  calories: number | null;
  /** Enough stock for one more portion. */
  inStock: boolean;
  inBuildYourOwn: boolean;
};

export type BlendPick = { base: string | null; fruits: string[]; boost: string | null };

/** What's still missing or wrong with a pick, in words; null when it can go in the cart. */
export function blendProblem(pick: BlendPick, ingredients: BlendIngredient[]): string | null {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  const usable = (id: string | null, kind: IngredientKind) => {
    const i = id ? byId.get(id) : undefined;
    return Boolean(i && i.kind === kind && i.inBuildYourOwn && i.inStock);
  };
  if (!pick.base) return "Pick a base.";
  if (!usable(pick.base, "base")) return "That base just ran out. Pick another.";
  if (!pick.fruits.length) return "Pick at least one fruit.";
  if (pick.fruits.length > MAX_FRUITS) return `Pick up to ${MAX_FRUITS} fruits.`;
  if (new Set(pick.fruits).size !== pick.fruits.length) return "Each fruit can only be picked once.";
  if (!pick.fruits.every((f) => usable(f, "fruit"))) return "One of those fruits just ran out. Pick another.";
  if (pick.boost && !usable(pick.boost, "boost")) return "That boost just ran out. Pick another.";
  return null;
}

export function pickedIds(pick: BlendPick): string[] {
  return [pick.base, ...pick.fruits, pick.boost].filter((x): x is string => Boolean(x));
}

/** Price and calories of a pick: the shop's base price plus each ingredient's extra. */
export function blendTotals(pick: BlendPick, ingredients: BlendIngredient[], basePrice: number): { price: number; calories: number } {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  let price = basePrice;
  let calories = 0;
  for (const id of pickedIds(pick)) {
    const i = byId.get(id);
    if (!i) continue;
    price += i.extraPrice;
    calories += i.calories ?? 0;
  }
  return { price, calories: Math.round(calories) };
}

/** "Mango, banana, oats, no added sugar" from names in base, fruit, boost order. */
export function blendDetail(names: { name: string; kind: IngredientKind }[], noSugar: boolean): string {
  const order: Record<IngredientKind, number> = { base: 0, fruit: 1, boost: 2, other: 3 };
  const parts = [...names].sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name)).map((n) => n.name);
  if (noSugar) parts.push("no added sugar");
  return parts.join(", ");
}

/** Check a stored blend against the shop's ingredients, the same way place_order does. */
export function checkStoredBlend(
  ids: string[],
  ingredients: BlendIngredient[],
): { ok: true; pick: BlendPick } | { ok: false } {
  const found = ids.map((id) => ingredients.find((i) => i.id === id));
  if (found.some((i) => !i || !i.inBuildYourOwn || !i.inStock)) return { ok: false };
  const list = found as BlendIngredient[];
  const bases = list.filter((i) => i.kind === "base");
  const fruits = list.filter((i) => i.kind === "fruit");
  const boosts = list.filter((i) => i.kind === "boost");
  if (bases.length !== 1 || fruits.length < 1 || fruits.length > MAX_FRUITS || boosts.length > 1 || list.some((i) => i.kind === "other")) {
    return { ok: false };
  }
  return { ok: true, pick: { base: bases[0].id, fruits: fruits.map((f) => f.id), boost: boosts[0]?.id ?? null } };
}

// Stock levels --------------------------------------------------------------------------------------

export type StockLevel = "ok" | "low" | "out";

export function stockLevel(stock: number, lowAt: number): StockLevel {
  if (stock <= 0) return "out";
  if (stock <= lowAt) return "low";
  return "ok";
}

/** How full the bar is, 0 to 100, against the shop's usual full stock. */
export function stockPercent(stock: number, fullAt: number): number {
  if (fullAt <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((stock / fullAt) * 100)));
}

/** "3", "2.5", "0.25" */
export function formatAmount(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** "14 left (pieces)" / "2 bunches" style line under an ingredient. */
export function stockLine(stock: number, unit: string, lowAt: number, hiddenBlends: number): { text: string; level: StockLevel } {
  const level = stockLevel(stock, lowAt);
  if (level === "out") {
    return {
      text: hiddenBlends ? `Out of stock · ${hiddenBlends} ${hiddenBlends === 1 ? "blend" : "blends"} hidden` : "Out of stock",
      level,
    };
  }
  const amount = `${formatAmount(stock)} left (${unit})`;
  return { text: level === "low" ? `Low · ${amount}` : amount, level };
}

/** The Today banner: the lowest ingredient that is low or out, and the blends it will hide. */
export function lowStockAlert(
  ingredients: { id: string; name: string; stock: number; lowAt: number }[],
  blendsUsing: Map<string, string[]>,
): { ingredient: string; level: Exclude<StockLevel, "ok">; blends: string[]; others: number } | null {
  const short = ingredients
    .map((i) => ({ ...i, level: stockLevel(i.stock, i.lowAt) }))
    .filter((i) => i.level !== "ok")
    .sort((a, b) => (a.level === b.level ? a.stock - b.stock || a.name.localeCompare(b.name) : a.level === "out" ? -1 : 1));
  if (!short.length) return null;
  const first = short[0];
  return { ingredient: first.name, level: first.level as "low" | "out", blends: blendsUsing.get(first.id) ?? [], others: short.length - 1 };
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// Vendor forms --------------------------------------------------------------------------------------

export const UNITS = ["pieces", "bunches", "cups", "kg", "litres", "packs", "bottles", "scoops"] as const;

const clean = (v: string | undefined, max: number) =>
  (v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** A number with up to 2 decimals, "" = null, anything else "bad". */
function decimal(v: string | undefined): number | null | "bad" {
  const s = (v ?? "").replace(/[,\s₦]/g, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "bad";
  return Number(s);
}

export type IngredientValue = {
  name: string;
  unit: string;
  stock: number;
  low_at: number;
  full_at: number;
  kind: IngredientKind;
  in_build_your_own: boolean;
  portion: number;
  extra_price: number;
  calories: number | null;
};
export type IngredientErrors = Partial<Record<keyof IngredientValue, string>>;

export function validateIngredient(input: Record<string, string | undefined>): { value: IngredientValue | null; errors: IngredientErrors } {
  const errors: IngredientErrors = {};
  const name = clean(input.name, 60);
  if (name.length < 2) errors.name = "Give the ingredient a name.";
  const unit = (UNITS as readonly string[]).includes(input.unit ?? "") ? (input.unit as string) : null;
  if (!unit) errors.unit = "Choose how you count it.";
  const kind = (INGREDIENT_KINDS as readonly string[]).includes(input.kind ?? "") ? (input.kind as IngredientKind) : null;
  if (!kind) errors.kind = "Choose what it is in a blend.";

  const stock = decimal(input.stock);
  if (stock === "bad" || (typeof stock === "number" && stock > 100000)) errors.stock = "Enter how much you have, e.g. 12 or 2.5.";
  const lowAt = decimal(input.low_at);
  if (lowAt === "bad" || (typeof lowAt === "number" && lowAt > 100000)) errors.low_at = "Enter a number, e.g. 3.";
  const fullAt = decimal(input.full_at);
  if (fullAt === "bad" || fullAt === 0 || (typeof fullAt === "number" && fullAt > 100000)) errors.full_at = "Enter how much you usually keep, e.g. 20.";
  else if (typeof fullAt === "number" && typeof lowAt === "number" && lowAt >= fullAt) errors.low_at = "The warning level must be below full stock.";
  const portion = decimal(input.portion);
  if (portion === "bad" || portion === 0 || (typeof portion === "number" && portion > 1000)) errors.portion = "Enter how much one portion uses, e.g. 1 or 0.25.";
  const extra = decimal(input.extra_price);
  if (extra === "bad" || (typeof extra === "number" && extra > 50000)) errors.extra_price = "Enter the extra price in naira, up to ₦50,000.";
  const calories = decimal(input.calories);
  if (calories === "bad" || (typeof calories === "number" && calories > 2000)) errors.calories = "Enter calories per portion, up to 2,000.";

  if (Object.keys(errors).length) return { value: null, errors };
  return {
    value: {
      name,
      unit: unit as string,
      stock: (stock as number | null) ?? 0,
      low_at: (lowAt as number | null) ?? 3,
      full_at: (fullAt as number | null) ?? 20,
      kind: kind as IngredientKind,
      in_build_your_own: kind !== "other" && (input.in_build_your_own === "on" || input.in_build_your_own === "true"),
      portion: (portion as number | null) ?? 1,
      extra_price: (extra as number | null) ?? 0,
      calories: calories as number | null,
    },
    errors,
  };
}

/** Recipe amounts from the product form: fields named "use_<ingredient id>". Empty = not used. */
export function parseRecipe(
  input: Record<string, string | undefined>,
  ingredientIds: string[],
): { recipe: { ingredient_id: string; amount: number }[]; error: string | null } {
  const recipe: { ingredient_id: string; amount: number }[] = [];
  for (const id of ingredientIds) {
    const amount = decimal(input[`use_${id}`]);
    if (amount === null || amount === 0) continue;
    if (amount === "bad" || amount > 1000) return { recipe: [], error: "Enter each amount as a number, e.g. 1 or 0.5." };
    recipe.push({ ingredient_id: id, amount });
  }
  return { recipe, error: null };
}

export const BLEND_CATEGORIES = ["Smoothies", "Fresh juice", "Fruit bowls", "Parfaits", "Fruit packs"] as const;

/** Build-your-own base price: "" turns it off. */
export function validateCustomPrice(v: string | undefined): { value: number | null; error: string | null } {
  const n = decimal(v);
  if (n === null) return { value: null, error: null };
  if (n === "bad" || n < 100 || n > 100000 || !Number.isInteger(n)) return { value: null, error: "Enter a price between ₦100 and ₦100,000, or leave it empty to turn it off." };
  return { value: n, error: null };
}

/** "[Vendor name] Blends" header subtitle: "Fresh juice · smoothies · fruit bowls · 20 min". */
export function shopTagline(types: string[], prepMins: number | null): string {
  const parts = types.map((t, i) => (i === 0 ? t : t.toLowerCase())).filter(Boolean).slice(0, 3);
  if (prepMins) parts.push(`${prepMins} min`);
  return parts.join(" · ");
}
