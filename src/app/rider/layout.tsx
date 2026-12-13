import { MobileShell } from "@/components/nav/mobile-shell";

export default function Layout({ children }: LayoutProps<"/rider">) {
  return <MobileShell app="rider">{children}</MobileShell>;
}
