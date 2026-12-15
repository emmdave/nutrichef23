import { RoleScreen } from "@/components/auth/role-screen";
import { ChatsView } from "@/components/messages/chats-view";
import { checkAccess } from "@/lib/auth/session";
import { listMyChats } from "@/lib/messages/server";

// Customer · Messages.
export default function Page() {
  return (
    <RoleScreen role="customer">
      <Chats />
    </RoleScreen>
  );
}

async function Chats() {
  const access = await checkAccess("customer");
  if (!access.ok) return null;
  return <ChatsView chats={await listMyChats(access.session.userId)} now={new Date()} />;
}
