// Display helpers for chef listings. Pure, so they are unit tested.

/** Minutes for a rider to collect and deliver, added to the chef's prep time for the "35 min" estimate. */
export const RIDE_ESTIMATE_MINS = 15;

/** "Chef Amara Obi". Leaves names that already start with "Chef" alone. */
export function chefDisplayName(fullName: string): string {
  const name = fullName.trim();
  return /^chef\b/i.test(name) ? name : `Chef ${name}`;
}

/** "Nigerian · Local": the cuisine, then specialties, two at most, no repeats. */
export function cuisineLine(cuisine: string | null, specialties: readonly string[] = []): string {
  const parts: string[] = [];
  for (const p of [cuisine, ...specialties]) {
    const v = p?.trim();
    if (v && !parts.some((x) => x.toLowerCase() === v.toLowerCase())) parts.push(v);
    if (parts.length === 2) break;
  }
  return parts.join(" · ");
}

/** Estimated minutes from order to door, or null when the chef has not set a prep time. */
export function deliveryEstimate(prepMins: number | null): number | null {
  if (!prepMins || prepMins <= 0) return null;
  return Math.round((prepMins + RIDE_ESTIMATE_MINS) / 5) * 5;
}

/** "4.9", or null when there are no ratings yet (shown as "New"). */
export function formatRating(rating: number | null, reviewCount: number): string | null {
  if (rating === null || reviewCount <= 0) return null;
  return rating.toFixed(1);
}

/** "Good morning" / "Good afternoon" / "Good evening" for an hour in Lagos time. */
export function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The current hour in Lagos (WAT, no daylight saving). */
export function lagosHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Lagos" }).format(now));
}

/**
 * Make free text safe to put inside a PostgREST `or=(...ilike...)` filter: keep letters, digits,
 * spaces and a few name characters; drop commas, brackets, dots, wildcards and quotes.
 */
export function cleanSearch(q: unknown): string {
  if (typeof q !== "string") return "";
  return q
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s&'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/** Read one value of a search param ("?tab=a&tab=b" gives "a"). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
