import { MobileShell } from "@/components/nav/mobile-shell";

export default function Layout({ children }: LayoutProps<"/">) {
  return <MobileShell app="customer">{children}</MobileShell>;
}
