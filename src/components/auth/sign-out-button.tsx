import { signOut } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonSecondary } from "@/components/ui/empty-state";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <SubmitButton className={buttonSecondary}>Log out</SubmitButton>
    </form>
  );
}
