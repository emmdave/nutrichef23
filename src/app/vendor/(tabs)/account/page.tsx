import { RoleScreen } from "@/components/auth/role-screen";
import { VendorAccountView } from "@/components/vendor/account-view";
import { NoShop } from "@/components/vendor/today-view";
import { checkAccess } from "@/lib/auth/session";
import { getDocuments, getPayoutLabel } from "@/lib/chef/server";
import { getVendorShop } from "@/lib/vendor/server";

// Vendor · Account: verification, shop settings, switch apps, sign out.
export default function VendorAccountPage() {
  return (
    <RoleScreen role="fruit_and_blend">
      <Account />
    </RoleScreen>
  );
}

async function Account() {
  const access = await checkAccess("fruit_and_blend");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const shop = await getVendorShop(userId);
  if (!shop) return <NoShop />;
  const [documents, payoutAccount] = await Promise.all([getDocuments(userId, "fruit_and_blend"), getPayoutLabel(userId, "fruit_and_blend")]);
  return <VendorAccountView shop={shop} documents={documents} payoutAccount={payoutAccount} session={access.session} today={new Date()} />;
}
