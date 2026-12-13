// Sign-in methods offered on the sign-in screen, in the order shown.
// Change NEXT_PUBLIC_SIGN_IN_METHODS (comma-separated: phone, email, google) to switch methods;
// each one must also be enabled in Supabase > Authentication > Sign In / Providers.
export type SignInMethod = "phone" | "email" | "google";

const ALL: readonly SignInMethod[] = ["phone", "email", "google"];
export const DEFAULT_SIGN_IN_METHODS: readonly SignInMethod[] = ["email"];

export function parseSignInMethods(raw: string | undefined): SignInMethod[] {
  const picked = (raw ?? "")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter((m): m is SignInMethod => (ALL as readonly string[]).includes(m));
  const unique = [...new Set(picked)];
  return unique.length ? unique : [...DEFAULT_SIGN_IN_METHODS];
}

export const signInMethods = parseSignInMethods(process.env.NEXT_PUBLIC_SIGN_IN_METHODS);

/**
 * Normalise a Nigerian mobile number typed after the +234 prefix ("0801 234 5678", "801-234-5678",
 * "+2348012345678") to E.164 (+2348012345678). Returns null if it isn't a 10-digit mobile number.
 */
export function normaliseNigerianPhone(input: string): string | null {
  let digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("234")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[789][01]\d{8}$/.test(digits)) return null;
  return `+234${digits}`;
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.trim());
}
