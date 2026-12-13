"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, LoaderCircle, Mail, Phone } from "lucide-react";
import Link from "next/link";
import type { AuthError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { isValidEmail, normaliseNigerianPhone, type SignInMethod } from "@/lib/auth/methods";
import { safeNextPath } from "@/lib/auth/redirects";

type CodeMethod = Exclude<SignInMethod, "google">;
const RESEND_SECONDS = 60;

const field =
  "min-h-12 w-full rounded-input border border-border bg-card px-4 text-base text-ink outline-none placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20";
const primaryButton =
  "inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-input bg-primary px-4 text-base font-semibold text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60";
const altButton =
  "inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-input border border-border bg-card px-4 text-sm font-semibold text-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

function friendlyError(error: AuthError): string {
  if (error.status === 429) return "Too many tries. Please wait a minute, then try again.";
  if (/expired|invalid/i.test(error.message)) return "That code is wrong or has expired. Check it, or send a new one.";
  return "Something went wrong on our side. Please try again.";
}

export function SignInForm({ methods }: { methods: SignInMethod[] }) {
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));
  const isNew = searchParams.get("new") === "1";
  const linkFailed = searchParams.get("error") === "link";

  const codeMethods = methods.filter((m): m is CodeMethod => m !== "google");
  const [method, setMethod] = useState<CodeMethod | null>(codeMethods[0] ?? null);
  const [value, setValue] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkFailed ? "That sign-in link didn't work. Please try again." : null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  useEffect(() => {
    if (sentTo) codeRef.current?.focus();
  }, [sentTo]);

  const continueUrl = `/auth/continue${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  function identifier(): string | null {
    if (method === "phone") return normaliseNigerianPhone(value);
    if (method === "email") return isValidEmail(value) ? value.trim().toLowerCase() : null;
    return null;
  }

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    const id = sentTo ?? identifier();
    if (!id || !method) {
      setError(method === "phone" ? "Enter your 10-digit mobile number, like 801 234 5678." : "Enter a valid email address.");
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const callback = `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
    const { error } =
      method === "phone"
        ? await supabase.auth.signInWithOtp({ phone: id, options: { channel: "sms" } })
        : await supabase.auth.signInWithOtp({ email: id, options: { emailRedirectTo: callback } });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    setSentTo(id);
    setCode("");
    setSecondsLeft(RESEND_SECONDS);
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!sentTo || !method) return;
    if (!/^\d{6,10}$/.test(code)) {
      setError("Enter the code we sent you.");
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } =
      method === "phone"
        ? await supabase.auth.verifyOtp({ phone: sentTo, token: code, type: "sms" })
        : await supabase.auth.verifyOtp({ email: sentTo, token: code, type: "email" });
    if (error) {
      setBusy(false);
      setError(friendlyError(error));
      return;
    }
    // Full page load: /auth/continue is a route handler that reads the new session cookie and
    // redirects to the right app, so the client router can't handle it.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(continueUrl);
  }

  async function signInWithGoogle() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}` },
    });
    if (error) {
      setBusy(false);
      setError(friendlyError(error));
    }
  }

  function switchMethod(to: CodeMethod) {
    setMethod(to);
    setValue("");
    setSentTo(null);
    setCode("");
    setError(null);
  }

  const others = methods.filter((m) => m !== method);
  const sentLabel = method === "phone" ? "by SMS" : "to your email";

  return (
    <div className="flex flex-1 flex-col">
      <Link
        href="/welcome"
        aria-label="Back"
        className="flex size-11 items-center justify-center rounded-input border border-border bg-card text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </Link>

      <h1 className="mt-6 text-[28px] leading-tight font-bold">{isNew ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-[15px] text-muted">
        {isNew ? "One account for ordering, and for cooking, riding or consulting later." : "Sign in to carry on where you left off."}
      </p>

      {method ? (
        <form onSubmit={sentTo ? verify : sendCode} className="mt-6" noValidate>
          {method === "phone" ? (
            <>
              <label htmlFor="phone" className="mb-2 block text-sm font-semibold">
                Phone number
              </label>
              <div className="flex gap-2">
                <span className="flex min-h-12 items-center rounded-input border border-border bg-card px-4 text-base font-medium">
                  +234
                </span>
                <input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="801 234 5678"
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError(null);
                  }}
                  disabled={Boolean(sentTo) || busy}
                  className={field}
                />
              </div>
            </>
          ) : (
            <>
              <label htmlFor="email" className="mb-2 block text-sm font-semibold">
                Email address
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                disabled={Boolean(sentTo) || busy}
                className={field}
              />
            </>
          )}

          {sentTo ? (
            <div className="mt-4 rounded-card border border-border bg-card p-4">
              <label htmlFor="code" className="block text-sm font-semibold">
                Enter the code we sent {sentLabel}
              </label>
              <input
                id="code"
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={10}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ""));
                  setError(null);
                }}
                className={`${field} mt-3 text-center text-2xl font-bold tracking-[0.5em]`}
              />
              <p className="mt-3 text-sm text-muted">
                Didn&apos;t get it?{" "}
                {secondsLeft > 0 ? (
                  <span className="font-semibold text-primary">
                    Resend in 0:{String(secondsLeft).padStart(2, "0")}
                  </span>
                ) : (
                  <button type="button" onClick={() => sendCode()} className="font-semibold text-primary underline-offset-2 hover:underline">
                    Send a new code
                  </button>
                )}
                {" · "}
                <button
                  type="button"
                  onClick={() => switchMethod(method)}
                  className="font-semibold text-primary underline-offset-2 hover:underline"
                >
                  Change {method === "phone" ? "number" : "email"}
                </button>
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className={`${primaryButton} mt-5`}>
            {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : null}
            {sentTo ? "Verify and continue" : "Send code"}
          </button>
        </form>
      ) : error ? (
        <p role="alert" className="mt-6 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      {others.length ? (
        <>
          {method ? (
            <div className="my-6 flex items-center gap-3 text-sm text-muted">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
          ) : (
            <div className="mt-6" />
          )}
          <div className="flex gap-3">
            {others.map((m) =>
              m === "google" ? (
                <button key={m} type="button" onClick={signInWithGoogle} disabled={busy} className={altButton}>
                  <GoogleMark />
                  Google
                </button>
              ) : (
                <button key={m} type="button" onClick={() => switchMethod(m)} disabled={busy} className={altButton}>
                  {m === "phone" ? <Phone className="size-[18px]" aria-hidden /> : <Mail className="size-[18px]" aria-hidden />}
                  {m === "phone" ? "Phone" : "Email"}
                </button>
              ),
            )}
          </div>
        </>
      ) : null}

      <p className="mt-auto pt-10 text-center text-xs text-muted">
        By continuing you agree to our{" "}
        <Link href="/legal/terms" className="font-semibold text-primary">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="font-semibold text-primary">
          Privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}
