// The customer's cart, as stored in carts.items. Two kinds of line:
//   { menu_item_id, quantity }                                  a dish or a shop's blend
//   { blend: { vendor_id, ingredient_ids, no_sugar }, quantity } a Fruit & Blend "build your own"
// Only ids and quantities are stored. Names and prices are read fresh from the database every time,
// and the server re-checks them at checkout, so nothing in the cart can set a price.

export type BlendChoice = { vendor_id: string; ingredient_ids: string[]; no_sugar: boolean };
export type ItemLine = { menu_item_id: string; quantity: number };
export type BlendLine = { blend: BlendChoice; quantity: number };
export type CartLine = ItemLine | BlendLine;

/** Most of one dish a customer can add in one order. */
export const MAX_QUANTITY = 20;
/** Most different dishes in one cart. */
export const MAX_LINES = 30;
/** A custom blend has a base, 1 to 4 fruits and maybe a boost: 2 to 6 ingredients. */
export const BLEND_MIN_INGREDIENTS = 2;
export const BLEND_MAX_INGREDIENTS = 6;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isBlendLine(line: CartLine): line is BlendLine {
  return "blend" in line;
}

/** A blend's ids, lower-cased, unique and sorted, or null when it can't be a blend. */
export function normaliseBlend(value: unknown): BlendChoice | null {
  if (!value || typeof value !== "object") return null;
  const { vendor_id, ingredient_ids, no_sugar } = value as Record<string, unknown>;
  if (!isUuid(vendor_id) || !Array.isArray(ingredient_ids) || !ingredient_ids.every(isUuid)) return null;
  const ids = [...new Set(ingredient_ids.map((id) => id.toLowerCase()))].sort();
  if (ids.length < BLEND_MIN_INGREDIENTS || ids.length > BLEND_MAX_INGREDIENTS) return null;
  return { vendor_id: vendor_id.toLowerCase(), ingredient_ids: ids, no_sugar: no_sugar === true };
}

/** One id per line: the dish id, or "blend:<shop>:<ids>[:ns]" for a custom blend. */
export function lineKey(line: CartLine): string {
  if (!isBlendLine(line)) return line.menu_item_id;
  const b = line.blend;
  return `blend:${b.vendor_id}:${b.ingredient_ids.join(",")}${b.no_sugar ? ":ns" : ""}`;
}

/** Read stored cart JSON, dropping anything malformed and merging repeated lines. */
export function parseCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, CartLine>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const { menu_item_id: id, quantity, blend } = raw as Record<string, unknown>;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0) continue;
    let line: CartLine | null = null;
    if (blend !== undefined) {
      const choice = normaliseBlend(blend);
      if (choice) line = { blend: choice, quantity };
    } else if (isUuid(id)) {
      line = { menu_item_id: id, quantity };
    }
    if (!line) continue;
    const key = lineKey(line);
    const prev = merged.get(key);
    merged.set(key, { ...line, quantity: Math.min(MAX_QUANTITY, (prev?.quantity ?? 0) + quantity) });
  }
  return [...merged.values()].slice(0, MAX_LINES);
}

/**
 * Set one line's quantity (0 removes it). `key` is a lineKey; a dish id that isn't in the cart yet
 * is added. Keeps the order lines were first added in.
 */
export function setLineQuantity(lines: CartLine[], key: string, quantity: number): CartLine[] {
  const qty = Math.max(0, Math.min(MAX_QUANTITY, Math.trunc(quantity)));
  const exists = lines.some((l) => lineKey(l) === key);
  if (qty === 0) return lines.filter((l) => lineKey(l) !== key);
  if (exists) return lines.map((l) => (lineKey(l) === key ? { ...l, quantity: qty } : l));
  if (lines.length >= MAX_LINES || key.startsWith("blend:")) return lines;
  return [...lines, { menu_item_id: key, quantity: qty }];
}

/** Add a custom blend (or more of the same one). */
export function addBlendLine(lines: CartLine[], blend: BlendChoice, quantity: number): CartLine[] {
  const choice = normaliseBlend(blend);
  if (!choice) return lines;
  const line: BlendLine = { blend: choice, quantity: Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(quantity))) };
  const key = lineKey(line);
  const existing = lines.find((l) => lineKey(l) === key);
  if (existing) return setLineQuantity(lines, key, existing.quantity + line.quantity);
  if (lines.length >= MAX_LINES) return lines;
  return [...lines, line];
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}
