import { MobileShell } from "@/components/nav/mobile-shell";

export default function Layout({ children }: LayoutProps<"/chef">) {
  return <MobileShell app="chef">{children}</MobileShell>;
}
