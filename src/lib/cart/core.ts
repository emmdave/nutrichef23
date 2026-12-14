// The customer's cart, as stored in carts.items: [{ menu_item_id, quantity }].
// Only ids and quantities are stored. Names and prices are read fresh from menu_items every
// time, and the server re-checks them at checkout, so nothing in the cart can set a price.

export type CartLine = { menu_item_id: string; quantity: number };

/** Most of one dish a customer can add in one order. */
export const MAX_QUANTITY = 20;
/** Most different dishes in one cart. */
export const MAX_LINES = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Read stored cart JSON, dropping anything malformed and merging repeated dishes. */
export function parseCart(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, number>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const { menu_item_id: id, quantity } = raw as Record<string, unknown>;
    if (!isUuid(id) || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0) continue;
    merged.set(id, Math.min(MAX_QUANTITY, (merged.get(id) ?? 0) + quantity));
  }
  return [...merged].slice(0, MAX_LINES).map(([menu_item_id, quantity]) => ({ menu_item_id, quantity }));
}

/** Set one dish's quantity (0 removes it). Keeps the order dishes were first added in. */
export function setLineQuantity(lines: CartLine[], menuItemId: string, quantity: number): CartLine[] {
  const qty = Math.max(0, Math.min(MAX_QUANTITY, Math.trunc(quantity)));
  const exists = lines.some((l) => l.menu_item_id === menuItemId);
  if (qty === 0) return lines.filter((l) => l.menu_item_id !== menuItemId);
  if (exists) return lines.map((l) => (l.menu_item_id === menuItemId ? { ...l, quantity: qty } : l));
  if (lines.length >= MAX_LINES) return lines;
  return [...lines, { menu_item_id: menuItemId, quantity: qty }];
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}
