import { MobileShell } from "@/components/nav/mobile-shell";

export default function Layout({ children }: LayoutProps<"/vendor">) {
  return <MobileShell app="fruit_and_blend">{children}</MobileShell>;
}
