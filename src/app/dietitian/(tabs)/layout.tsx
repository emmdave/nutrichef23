import { MobileShell } from "@/components/nav/mobile-shell";

export default function Layout({ children }: LayoutProps<"/dietitian">) {
  return <MobileShell app="dietitian">{children}</MobileShell>;
}
