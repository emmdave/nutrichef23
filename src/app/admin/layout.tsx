import { AdminShell } from "@/components/nav/admin-shell";

export default function Layout({ children }: LayoutProps<"/admin">) {
  return <AdminShell>{children}</AdminShell>;
}
