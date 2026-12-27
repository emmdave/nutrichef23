import {
  Bike,
  CalendarDays,
  Compass,
  CreditCard,
  House,
  LayoutGrid,
  List,
  MessageSquare,
  Package,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  User,
  Users,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_SECTIONS, type AdminSection } from "@/lib/roles";

export type NavItem = { label: string; href: string; Icon: LucideIcon };

// Bottom navigation for each mobile app, as in the design canvas.
export const BOTTOM_NAV = {
  customer: [
    { label: "Home", href: "/", Icon: House },
    { label: "Explore", href: "/explore", Icon: Compass },
    { label: "Orders", href: "/orders", Icon: ReceiptText },
    { label: "Messages", href: "/messages", Icon: MessageSquare },
    { label: "Profile", href: "/profile", Icon: User },
  ],
  chef: [
    { label: "Today", href: "/chef", Icon: House },
    { label: "Orders", href: "/chef/orders", Icon: ReceiptText },
    { label: "Menu", href: "/chef/menu", Icon: UtensilsCrossed },
    { label: "Earnings", href: "/chef/earnings", Icon: Wallet },
    { label: "Account", href: "/chef/account", Icon: User },
  ],
  fruit_and_blend: [
    { label: "Today", href: "/vendor", Icon: House },
    { label: "Orders", href: "/vendor/orders", Icon: ReceiptText },
    { label: "Products", href: "/vendor/products", Icon: Package },
    { label: "Earnings", href: "/vendor/earnings", Icon: Wallet },
    { label: "Account", href: "/vendor/account", Icon: User },
  ],
  rider: [
    { label: "Home", href: "/rider", Icon: House },
    { label: "Trips", href: "/rider/trips", Icon: Bike },
    { label: "Earnings", href: "/rider/earnings", Icon: Wallet },
    { label: "Account", href: "/rider/account", Icon: User },
  ],
  dietitian: [
    { label: "Today", href: "/dietitian", Icon: House },
    { label: "Calendar", href: "/dietitian/calendar", Icon: CalendarDays },
    { label: "Patients", href: "/dietitian/patients", Icon: Users },
    { label: "Earnings", href: "/dietitian/earnings", Icon: Wallet },
    { label: "Account", href: "/dietitian/account", Icon: User },
  ],
} as const satisfies Record<string, readonly NavItem[]>;

export type MobileApp = keyof typeof BOTTOM_NAV;

export const ADMIN_ICONS: Record<AdminSection, LucideIcon> = {
  overview: LayoutGrid,
  orders: ReceiptText,
  verification: ShieldCheck,
  customers: User,
  payouts: CreditCard,
  auditLog: List,
  settings: SlidersHorizontal,
};

export const ADMIN_SECTION_KEYS = Object.keys(ADMIN_SECTIONS) as AdminSection[];

/** A tab is active on its own page and, except for an app's first tab, on pages below it. */
export function isActive(pathname: string, href: string, isFirst: boolean): boolean {
  if (pathname === href) return true;
  return !isFirst && pathname.startsWith(`${href}/`);
}
