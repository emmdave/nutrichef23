import { Suspense } from "react";
import type { Metadata } from "next";
import { signInMethods } from "@/lib/auth/methods";
import { testSignInEnabled } from "@/lib/auth/test-accounts";
import { SignInForm } from "./sign-in-form";
import { TestSignIn } from "./test-sign-in";

export const metadata: Metadata = { title: "Sign in · NutriChef" };

export default function SignInPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-6 pb-6">
      <Suspense fallback={null}>
        <SignInForm methods={signInMethods} extra={testSignInEnabled ? <TestSignIn /> : null} />
      </Suspense>
    </main>
  );
}
