const naira = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });

/** ₦4,500. Amounts are whole naira; kobo are rounded away. Negative amounts read −₦40,000. */
export function formatNaira(amount: number, { sign = false }: { sign?: boolean } = {}): string {
  const body = `₦${naira.format(Math.abs(Math.round(amount)))}`;
  if (amount < 0) return `−${body}`;
  return sign && amount > 0 ? `+${body}` : body;
}

/** "620 kcal" */
export function formatKcal(kcal: number): string {
  return `${naira.format(Math.round(kcal))} kcal`;
}
