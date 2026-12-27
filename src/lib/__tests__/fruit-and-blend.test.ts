import { describe, expect, it } from "vitest";
import { addBlendLine, lineKey, normaliseBlend, parseCart, setLineQuantity, type CartLine } from "@/lib/cart/core";
import {
  blendDetail,
  blendProblem,
  blendTotals,
  checkStoredBlend,
  lowStockAlert,
  parseRecipe,
  stockLine,
  stockPercent,
  validateCustomPrice,
  validateIngredient,
  type BlendIngredient,
} from "@/lib/fruit-and-blend/core";

const SHOP = "a0000000-0000-4000-8000-000000000001";
const MILK = "b0000000-0000-4000-8000-000000000001";
const MANGO = "b0000000-0000-4000-8000-000000000002";
const BANANA = "b0000000-0000-4000-8000-000000000003";
const OATS = "b0000000-0000-4000-8000-000000000004";
const YOG = "b0000000-0000-4000-8000-000000000005";

const ing = (id: string, name: string, kind: BlendIngredient["kind"], extra = 0, inStock = true): BlendIngredient => ({
  id,
  name,
  kind,
  extraPrice: extra,
  calories: 50,
  inStock,
  inBuildYourOwn: true,
});
const ALL = [ing(MILK, "Milk", "base"), ing(MANGO, "Mango", "fruit", 200), ing(BANANA, "Banana", "fruit"), ing(OATS, "Oats", "boost", 100), ing(YOG, "Yoghurt", "base", 0, false)];

describe("build your own", () => {
  it("asks for a base, then a fruit", () => {
    expect(blendProblem({ base: null, fruits: [], boost: null }, ALL)).toBe("Pick a base.");
    expect(blendProblem({ base: MILK, fruits: [], boost: null }, ALL)).toBe("Pick at least one fruit.");
    expect(blendProblem({ base: MILK, fruits: [MANGO], boost: null }, ALL)).toBeNull();
  });

  it("refuses an ingredient that ran out or of the wrong kind", () => {
    expect(blendProblem({ base: YOG, fruits: [MANGO], boost: null }, ALL)).toMatch(/ran out/);
    expect(blendProblem({ base: MILK, fruits: [OATS], boost: null }, ALL)).toMatch(/ran out/);
  });

  it("adds each ingredient's extra to the base price", () => {
    expect(blendTotals({ base: MILK, fruits: [MANGO, BANANA], boost: OATS }, ALL, 1500)).toEqual({ price: 1800, calories: 200 });
  });

  it("writes the detail base first, then fruit, then boost", () => {
    expect(
      blendDetail(
        [
          { name: "Oats", kind: "boost" },
          { name: "Mango", kind: "fruit" },
          { name: "Milk", kind: "base" },
        ],
        true,
      ),
    ).toBe("Milk, Mango, Oats, no added sugar");
  });

  it("checks a stored blend the way place_order does", () => {
    expect(checkStoredBlend([MILK, MANGO, OATS], ALL)).toEqual({ ok: true, pick: { base: MILK, fruits: [MANGO], boost: OATS } });
    expect(checkStoredBlend([MILK, OATS], ALL)).toEqual({ ok: false });
    expect(checkStoredBlend([MILK, YOG, MANGO], ALL)).toEqual({ ok: false });
  });
});

describe("blend lines in the cart", () => {
  const blend = { vendor_id: SHOP, ingredient_ids: [MANGO, MILK], no_sugar: true };

  it("sorts ids so the same blend is one line", () => {
    const cart = addBlendLine(addBlendLine([], blend, 1), { ...blend, ingredient_ids: [MILK, MANGO] }, 2);
    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(3);
    expect(lineKey(cart[0])).toBe(`blend:${SHOP}:${MILK},${MANGO}:ns`);
  });

  it("keeps sugar and no sugar apart", () => {
    expect(addBlendLine(addBlendLine([], blend, 1), { ...blend, no_sugar: false }, 1)).toHaveLength(2);
  });

  it("reads blends back from stored JSON and drops bad ones", () => {
    const stored = [{ blend, quantity: 1 }, { blend: { vendor_id: SHOP, ingredient_ids: [MILK] }, quantity: 1 }, { blend: { vendor_id: "x", ingredient_ids: [MILK, MANGO] }, quantity: 1 }];
    const cart = parseCart(stored);
    expect(cart).toHaveLength(1);
    expect(normaliseBlend(blend)?.ingredient_ids).toEqual([MILK, MANGO]);
  });

  it("changes and removes a blend by its key but never invents one", () => {
    const cart: CartLine[] = addBlendLine([], blend, 1);
    const key = lineKey(cart[0]);
    expect(setLineQuantity(cart, key, 4)[0].quantity).toBe(4);
    expect(setLineQuantity(cart, key, 0)).toEqual([]);
    expect(setLineQuantity([], key, 1)).toEqual([]);
  });
});

describe("stock", () => {
  it("words the level the way the canvas does", () => {
    expect(stockLine(3, "pieces", 3, 0)).toEqual({ text: "Low · 3 left (pieces)", level: "low" });
    expect(stockLine(14, "pieces", 3, 0)).toEqual({ text: "14 left (pieces)", level: "ok" });
    expect(stockLine(0, "cups", 3, 2)).toEqual({ text: "Out of stock · 2 blends hidden", level: "out" });
    expect(stockPercent(5, 20)).toBe(25);
    expect(stockPercent(30, 20)).toBe(100);
  });

  it("alerts about what is out first, then the lowest", () => {
    const list = [
      { id: "p", name: "Pineapple", stock: 2, lowAt: 3 },
      { id: "s", name: "Strawberries", stock: 0, lowAt: 3 },
      { id: "m", name: "Mango", stock: 14, lowAt: 3 },
    ];
    expect(lowStockAlert(list, new Map([["s", ["Berry blast", "Pink bowl"]]]))).toEqual({
      ingredient: "Strawberries",
      level: "out",
      blends: ["Berry blast", "Pink bowl"],
      others: 1,
    });
    expect(lowStockAlert([list[2]], new Map())).toBeNull();
  });
});

describe("vendor forms", () => {
  it("validates an ingredient with sensible defaults", () => {
    const { value } = validateIngredient({ name: " Mango ", unit: "pieces", kind: "fruit", stock: "12", in_build_your_own: "on" });
    expect(value).toMatchObject({ name: "Mango", stock: 12, low_at: 3, full_at: 20, portion: 1, extra_price: 0, in_build_your_own: true });
    expect(validateIngredient({ name: "Mango", unit: "pieces", kind: "fruit", low_at: "30", full_at: "20" }).errors.low_at).toBeTruthy();
    expect(validateIngredient({ name: "Ice", unit: "cups", kind: "other", in_build_your_own: "on" }).value?.in_build_your_own).toBe(false);
  });

  it("reads recipe amounts only for the shop's own ingredients", () => {
    expect(parseRecipe({ [`use_${MANGO}`]: "1", [`use_${MILK}`]: "0.5", [`use_${OATS}`]: "", use_other: "3" }, [MILK, MANGO, OATS])).toEqual({
      recipe: [
        { ingredient_id: MILK, amount: 0.5 },
        { ingredient_id: MANGO, amount: 1 },
      ],
      error: null,
    });
    expect(parseRecipe({ [`use_${MANGO}`]: "lots" }, [MANGO]).error).toBeTruthy();
  });

  it("turns build your own off with an empty price", () => {
    expect(validateCustomPrice("")).toEqual({ value: null, error: null });
    expect(validateCustomPrice("1,500")).toEqual({ value: 1500, error: null });
    expect(validateCustomPrice("50").error).toBeTruthy();
  });
});
