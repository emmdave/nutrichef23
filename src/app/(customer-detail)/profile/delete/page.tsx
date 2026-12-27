import { RoleScreen } from "@/components/auth/role-screen";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TopBar } from "@/components/ui/top-bar";

// Profile > Delete account. Says plainly what goes and what is kept, then asks for DELETE.
export default function DeleteAccountPage() {
  return (
    <RoleScreen role="customer">
      <main className="flex flex-1 flex-col pb-10">
        <TopBar title="Delete account" backHref="/profile" />
        <div className="flex flex-col gap-4 px-5">
          <Card padding="lg" className="flex flex-col gap-3 text-sm text-ink">
            <p className="font-bold">This can&apos;t be undone. Deleting your account:</p>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted">
              <li>signs you out and removes your login</li>
              <li>erases your health profile, meal plans, calorie scans and Nutri chats</li>
              <li>erases your addresses, cart, notifications, reviews, chats and uploaded files</li>
              <li>
                keeps past orders and consultations for our financial records, with your name, phone, address and notes
                removed
              </li>
            </ul>
            <p className="text-muted">
              If you have an order on its way or an upcoming consultation, finish or cancel it first. Chef, vendor, rider and
              dietitian accounts are closed through support, so payouts are settled.
            </p>
          </Card>
          <DeleteAccountForm />
          <ButtonLink href="/profile" variant="secondary" block>
            Keep my account
          </ButtonLink>
        </div>
      </main>
    </RoleScreen>
  );
}
