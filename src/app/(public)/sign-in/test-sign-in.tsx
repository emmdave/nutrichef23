"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { FlaskConical, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/auth/redirects";
import { buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/field";
import { TEST_ACCOUNT_DOMAIN, TEST_ACCOUNTS } from "@/lib/auth/test-accounts";

// Preview builds only (TEST_SIGN_IN=true): sign in to the dev database's test accounts with a
// password, because those addresses can't receive a sign-in code. Real accounts have no password.
export function TestSignIn() {
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));
  const [email, setEmail] = useState<string>(TEST_ACCOUNTS[0].email);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (!email.endsWith(`@${TEST_ACCOUNT_DOMAIN}`)) {
      setError("Only test accounts can sign in here.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    if (error) {
      setBusy(false);
      setError(error.status === 429 ? "Too many tries. Please wait a minute." : "That password is wrong.");
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/auth/continue${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }

  return (
    <form onSubmit={signIn} className="mt-8 rounded-card border border-dashed border-border bg-card p-4" noValidate>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <FlaskConical className="size-[18px] text-primary" aria-hidden />
        Test accounts (preview only)
      </p>
      <label htmlFor="test-account" className="mt-3 mb-2 block text-sm font-semibold">
        Sign in as
      </label>
      <select
        id="test-account"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
        className={inputClasses}
      >
        {TEST_ACCOUNTS.map((a) => (
          <option key={a.email} value={a.email}>
            {a.label}
          </option>
        ))}
      </select>
      <label htmlFor="test-password" className="mt-3 mb-2 block text-sm font-semibold">
        Test password
      </label>
      <input
        id="test-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError(null);
        }}
        className={inputClasses}
      />
      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy || !password} className={buttonClasses({ variant: "secondary", block: true, className: "mt-4" })}>
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : null}
        Sign in to test account
      </button>
    </form>
  );
}
