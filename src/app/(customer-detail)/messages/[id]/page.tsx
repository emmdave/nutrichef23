import { notFound } from "next/navigation";
import { RoleScreen } from "@/components/auth/role-screen";
import { LiveRefresh } from "@/components/customer/live-refresh";
import { ChatPanel } from "@/components/messages/chat-panel";
import { Avatar } from "@/components/ui/avatar";
import { TopBar } from "@/components/ui/top-bar";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { sessionLine } from "@/lib/dietitian/core";
import { getMyChat } from "@/lib/messages/server";

// Customer · one chat (with their dietitian). Private to the two of them.
export default function ChatPage({ params }: PageProps<"/messages/[id]">) {
  return (
    <RoleScreen role="customer">
      <Chat params={params} />
    </RoleScreen>
  );
}

async function Chat({ params }: { params: PageProps<"/messages/[id]">["params"] }) {
  const [{ id }, access] = await Promise.all([params, checkAccess("customer")]);
  if (!access.ok) return null;
  if (!isUuid(id)) notFound();
  const chat = await getMyChat(access.session.userId, id);
  if (!chat) notFound();
  const now = new Date();
  const next = chat.nextSession;
  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <LiveRefresh seconds={8} />
      <div className="sticky top-0 z-10 border-b border-border bg-background">
        <TopBar
          backHref="/messages"
          leading={<Avatar name={chat.partnerName} tone="mint" size="lg" shape="rounded" />}
          title={chat.partnerName}
          subtitle={next ? sessionLine({ status: "booked", scheduledAt: next.scheduledAt, durationMins: next.durationMins }, now) : chat.partnerType === "dietitian" ? "Your dietitian" : undefined}
        />
      </div>
      <ChatPanel
        threadId={chat.id}
        messages={chat.messages}
        active={chat.active}
        planHrefPrefix="/meal-plans/"
        emptyText="Say hello and tell your dietitian what you'd like help with. Only the two of you can read this chat."
        now={now}
      />
    </main>
  );
}
