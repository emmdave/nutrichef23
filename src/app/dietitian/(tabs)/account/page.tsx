import { RoleScreen } from "@/components/auth/role-screen";
import { ProfessionalAccount } from "@/components/auth/professional-account";
import { DietitianAccountView } from "@/components/dietitian/account-view";
import { checkAccess } from "@/lib/auth/session";
import { getDocuments, getPayoutLabel } from "@/lib/chef/server";
import { getPractice } from "@/lib/dietitian/server";

// Dietitian · Account: bookings switch, availability, verification, switch apps, sign out.
export default function DietitianAccountPage() {
  return (
    <RoleScreen role="dietitian">
      <Account />
    </RoleScreen>
  );
}

async function Account() {
  const access = await checkAccess("dietitian");
  if (!access.ok) return null;
  const userId = access.session.userId;
  const practice = await getPractice(userId);
  if (!practice) return <ProfessionalAccount role="dietitian" />;
  const [documents, payoutAccount] = await Promise.all([getDocuments(userId, "dietitian"), getPayoutLabel(userId, "dietitian")]);
  return <DietitianAccountView practice={practice} documents={documents} payoutAccount={payoutAccount} session={access.session} today={new Date()} />;
}
