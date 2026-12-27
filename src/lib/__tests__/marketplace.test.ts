import { describe, expect, it } from "vitest";
import { MAX_LINES, MAX_QUANTITY, cartCount, parseCart, setLineQuantity } from "@/lib/cart/core";
import { chefDisplayName, cleanSearch, cuisineLine, deliveryEstimate, formatRating, greetingFor, lagosHour } from "@/lib/marketplace/format";

const A = "3d4e5f60-7182-4930-9c4d-5e6f7a8b9c0d";
const B = "4e5f6071-8293-4a41-8d5e-6f7a8b9c0d1e";

describe("parseCart", () => {
  it("keeps valid lines and merges repeats", () => {
    expect(parseCart([{ menu_item_id: A, quantity: 2 }, { menu_item_id: A, quantity: 1 }, { menu_item_id: B, quantity: 1 }])).toEqual([
      { menu_item_id: A, quantity: 3 },
      { menu_item_id: B, quantity: 1 },
    ]);
  });
  it.each([null, {}, "x", [{ menu_item_id: "nope", quantity: 1 }], [{ menu_item_id: A, quantity: 0 }], [{ menu_item_id: A, quantity: 1.5 }], [{ menu_item_id: A, quantity: "2" }]])(
    "drops bad data %j",
    (value) => expect(parseCart(value)).toEqual([]),
  );
  it("caps quantities", () => {
    expect(parseCart([{ menu_item_id: A, quantity: 500 }])).toEqual([{ menu_item_id: A, quantity: MAX_QUANTITY }]);
  });
});

describe("setLineQuantity", () => {
  const lines = [{ menu_item_id: A, quantity: 1 }];
  it("adds, updates and removes", () => {
    expect(setLineQuantity(lines, B, 2)).toEqual([...lines, { menu_item_id: B, quantity: 2 }]);
    expect(setLineQuantity(lines, A, 4)).toEqual([{ menu_item_id: A, quantity: 4 }]);
    expect(setLineQuantity(lines, A, 0)).toEqual([]);
  });
  it("never goes past the limits", () => {
    expect(setLineQuantity(lines, A, 99)[0].quantity).toBe(MAX_QUANTITY);
    const full = Array.from({ length: MAX_LINES }, (_, i) => ({ menu_item_id: `${i}`, quantity: 1 }));
    expect(setLineQuantity(full, A, 1)).toHaveLength(MAX_LINES);
  });
  it("counts items", () => {
    expect(cartCount([{ menu_item_id: A, quantity: 2 }, { menu_item_id: B, quantity: 3 }])).toBe(5);
  });
});

describe("listing display", () => {
  it("names chefs once", () => {
    expect(chefDisplayName("Amara Obi")).toBe("Chef Amara Obi");
    expect(chefDisplayName("Chef Amara")).toBe("Chef Amara");
  });
  it("builds the cuisine line", () => {
    expect(cuisineLine("Nigerian", ["Local", "Soups"])).toBe("Nigerian · Local");
    expect(cuisineLine("Vegan", ["vegan", "Healthy"])).toBe("Vegan · Healthy");
    expect(cuisineLine(null, [])).toBe("");
  });
  it("estimates delivery from prep time", () => {
    expect(deliveryEstimate(20)).toBe(35);
    expect(deliveryEstimate(null)).toBeNull();
  });
  it("shows New until there are reviews", () => {
    expect(formatRating(4.86, 12)).toBe("4.9");
    expect(formatRating(null, 0)).toBeNull();
    expect(formatRating(5, 0)).toBeNull();
  });
  it("greets by Lagos time", () => {
    expect(lagosHour(new Date("2026-12-14T11:30:00Z"))).toBe(12);
    expect(greetingFor(9)).toBe("Good morning");
    expect(greetingFor(12)).toBe("Good afternoon");
    expect(greetingFor(19)).toBe("Good evening");
  });
});

describe("cleanSearch", () => {
  it("keeps words and drops filter syntax", () => {
    expect(cleanSearch("  Jollof   rice ")).toBe("Jollof rice");
    expect(cleanSearch("a,name.eq.x)")).toBe("a name eq x");
    expect(cleanSearch("50%_off*")).toBe("50 off");
    expect(cleanSearch("Amara's ofe-nsala & co")).toBe("Amara's ofe-nsala & co");
    expect(cleanSearch(["x"])).toBe("");
    expect(cleanSearch("x".repeat(100))).toHaveLength(60);
  });
});
