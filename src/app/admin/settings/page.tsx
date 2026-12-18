import { RoleScreen } from "@/components/auth/role-screen";
import { AdminTeam } from "@/components/admin-money/admin-team";
import { SettingsForm } from "@/components/admin-money/settings-form";
import { checkAccess } from "@/lib/auth/session";
import { getAdminTeam, getSettings } from "@/lib/admin-money/server";

// Admin · Fees & settings (owners / super admins).
export default function Page() {
  return (
    <RoleScreen role="admin" adminSection="settings">
      <Settings />
    </RoleScreen>
  );
}

async function Settings() {
  const access = await checkAccess("admin", "settings");
  if (!access.ok) return null;
  const [settings, team] = await Promise.all([getSettings(), getAdminTeam()]);
  return (
    <>
      <SettingsForm settings={settings} />
      <AdminTeam team={team} />
    </>
  );
}
