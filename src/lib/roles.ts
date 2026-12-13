import type { Database } from "@/lib/supabase/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type AdminRole = Database["public"]["Enums"]["admin_role"];

export const APP_ROLES: readonly AppRole[] = ["customer", "chef", "fruit_and_blend", "rider", "dietitian", "admin"];

/** Roles that open their own app area. Customer is the default area at "/". */
export const PROFESSIONAL_ROLES = ["chef", "fruit_and_blend", "rider", "dietitian", "admin"] as const satisfies readonly AppRole[];

/** Roles a person can apply for (admin is granted by a super admin, never applied for). */
export const APPLICABLE_ROLES = ["chef", "fruit_and_blend", "rider", "dietitian"] as const satisfies readonly AppRole[];
export type ApplicableRole = (typeof APPLICABLE_ROLES)[number];

type RoleInfo = {
  /** Short name, e.g. on a role switcher. */
  label: string;
  /** Where this role's app starts. */
  home: string;
  /** Path prefix that belongs to this role's area ("/" for customer). */
  area: string;
};

export const ROLE_INFO: Record<AppRole, RoleInfo> = {
  customer: { label: "Customer", home: "/", area: "/" },
  chef: { label: "Chef", home: "/chef", area: "/chef" },
  fruit_and_blend: { label: "Fruit & Blend vendor", home: "/vendor", area: "/vendor" },
  rider: { label: "Rider", home: "/rider", area: "/rider" },
  dietitian: { label: "Dietitian", home: "/dietitian", area: "/dietitian" },
  admin: { label: "Admin", home: "/admin", area: "/admin" },
};

/** Copy for the "Work with NutriChef" rows on the customer profile. */
export const APPLY_COPY: Record<ApplicableRole, { title: string; slug: string }> = {
  chef: { title: "Become a chef", slug: "chef" },
  fruit_and_blend: { title: "Sell Fruit & Blend", slug: "fruit-and-blend" },
  rider: { title: "Ride with us", slug: "rider" },
  dietitian: { title: "Become a dietitian", slug: "dietitian" },
};

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && (APP_ROLES as readonly string[]).includes(value);
}

export function isApplicableRole(role: AppRole): role is ApplicableRole {
  return (APPLICABLE_ROLES as readonly AppRole[]).includes(role);
}

export function roleFromApplySlug(slug: string): ApplicableRole | null {
  const match = APPLICABLE_ROLES.find((role) => APPLY_COPY[role].slug === slug);
  return match ?? null;
}

function inArea(path: string, area: string) {
  return path === area || path.startsWith(`${area}/`);
}

/** Which role's area a path belongs to. Anything outside a professional area is the customer app. */
export function roleForPath(path: string): AppRole {
  for (const role of PROFESSIONAL_ROLES) {
    if (inArea(path, ROLE_INFO[role].area)) return role;
  }
  return "customer";
}

// Admin sections and the admin sub-roles that may open them. super_admin opens everything.
export const ADMIN_SECTIONS = {
  overview: { label: "Overview", href: "/admin", roles: ["operations", "verification", "finance", "support"] },
  orders: { label: "Orders & dispatch", href: "/admin/orders", roles: ["operations", "support"] },
  verification: { label: "Verification", href: "/admin/verification", roles: ["verification"] },
  customers: { label: "Customers", href: "/admin/customers", roles: ["operations", "support"] },
  payouts: { label: "Payouts", href: "/admin/payouts", roles: ["finance"] },
  auditLog: { label: "Audit log", href: "/admin/audit-log", roles: [] },
  settings: { label: "Fees & settings", href: "/admin/settings", roles: [] },
} as const satisfies Record<string, { label: string; href: string; roles: readonly AdminRole[] }>;

export type AdminSection = keyof typeof ADMIN_SECTIONS;

export function canOpenAdminSection(adminRole: AdminRole | null, section: AdminSection): boolean {
  if (!adminRole) return false;
  if (adminRole === "super_admin") return true;
  return (ADMIN_SECTIONS[section].roles as readonly AdminRole[]).includes(adminRole);
}
