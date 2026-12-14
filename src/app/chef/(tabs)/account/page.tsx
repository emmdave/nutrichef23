import { RoleScreen } from "@/components/auth/role-screen";
import { ChefAccountView } from "@/components/chef/account-view";
import { NoKitchen } from "@/components/chef/today-view";
import { checkAccess } from "@/lib/auth/session";
import { getDocuments, getKitchen, getMaxDeliveryKm, getPayoutLabel } from "@/lib/chef/server";

// Chef · Account (canvas "Chef · Verification").
export default function ChefAccountPage() {
  return (
    <RoleScreen role="chef">
      <Account />
    </RoleScreen>
  );
}

async function Account() {
  const access = await checkAccess("chef");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const kitchen = await getKitchen(userId);
  if (!kitchen) return <NoKitchen />;
  const [documents, payoutAccount, maxDeliveryKm] = await Promise.all([getDocuments(userId), getPayoutLabel(userId), getMaxDeliveryKm()]);
  return (
    <ChefAccountView
      kitchen={kitchen}
      documents={documents}
      payoutAccount={payoutAccount}
      maxDeliveryKm={maxDeliveryKm}
      session={access.session}
      today={new Date()}
    />
  );
}
