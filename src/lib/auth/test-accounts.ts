// Test accounts in the DEV database (supabase/seed/test_accounts.sql). Shown on the sign-in screen
// only when TEST_SIGN_IN=true, which must never be set on production.
export const TEST_ACCOUNT_DOMAIN = "test.nutrichef.invalid";

export const TEST_ACCOUNTS = [
  { email: `customer@${TEST_ACCOUNT_DOMAIN}`, label: "Customer" },
  { email: `chef@${TEST_ACCOUNT_DOMAIN}`, label: "Home chef" },
  { email: `vendor@${TEST_ACCOUNT_DOMAIN}`, label: "Fruit & Blend vendor" },
  { email: `rider@${TEST_ACCOUNT_DOMAIN}`, label: "Rider" },
  { email: `dietitian@${TEST_ACCOUNT_DOMAIN}`, label: "Dietitian" },
  { email: `admin@${TEST_ACCOUNT_DOMAIN}`, label: "Admin (super admin)" },
] as const;

export const testSignInEnabled = process.env.TEST_SIGN_IN === "true";
