import { describe, expect, it } from "vitest";
import { landingPath, isPublicPath, safeNextPath } from "@/lib/auth/redirects";
import { normaliseNigerianPhone, parseSignInMethods, isValidEmail } from "@/lib/auth/methods";
import { canOpenAdminSection, roleForPath, roleFromApplySlug } from "@/lib/roles";
import { isActive } from "@/components/nav/nav-config";

describe("safeNextPath", () => {
  it("keeps same-site paths with their query", () => {
    expect(safeNextPath("/chef/orders?tab=new")).toBe("/chef/orders?tab=new");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "evil.com", "", null, "/sign-in", "/welcome", "/auth/continue", "/x\n"])(
    "rejects %j",
    (value) => expect(safeNextPath(value)).toBeNull(),
  );
});

describe("landingPath", () => {
  const chef = { roles: ["customer", "chef"] as const };
  it("opens the last-used role's app", () => {
    expect(landingPath({ next: null, activeRole: "chef", roles: [...chef.roles] })).toBe("/chef");
    expect(landingPath({ next: null, activeRole: "customer", roles: [...chef.roles] })).toBe("/");
  });
  it("follows next when the person may open it", () => {
    expect(landingPath({ next: "/chef/menu", activeRole: "customer", roles: [...chef.roles] })).toBe("/chef/menu");
    expect(landingPath({ next: "/orders", activeRole: "chef", roles: [...chef.roles] })).toBe("/orders");
  });
  it("ignores next for a role they don't hold", () => {
    expect(landingPath({ next: "/admin", activeRole: "chef", roles: [...chef.roles] })).toBe("/chef");
  });
  it("falls back to the customer app if the last role was taken away", () => {
    expect(landingPath({ next: null, activeRole: "rider", roles: ["customer"] })).toBe("/");
  });
});

describe("roleForPath", () => {
  it("maps areas to roles", () => {
    expect(roleForPath("/vendor/products")).toBe("fruit_and_blend");
    expect(roleForPath("/admin")).toBe("admin");
    expect(roleForPath("/chefs")).toBe("customer"); // a customer page, not the chef app
    expect(roleForPath("/profile")).toBe("customer");
  });
});

describe("public paths", () => {
  it("lets signed-out visitors open only welcome, sign-in, auth and legal", () => {
    expect(isPublicPath("/welcome")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/authors")).toBe(false);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/chef")).toBe(false);
  });
});

describe("admin sections", () => {
  it("lets super admins open everything", () => {
    expect(canOpenAdminSection("super_admin", "settings")).toBe(true);
  });
  it("limits sub-roles to their sections", () => {
    expect(canOpenAdminSection("finance", "payouts")).toBe(true);
    expect(canOpenAdminSection("finance", "verification")).toBe(false);
    expect(canOpenAdminSection("verification", "auditLog")).toBe(false);
    expect(canOpenAdminSection(null, "overview")).toBe(false);
  });
});

describe("sign-in inputs", () => {
  it.each([
    ["801 234 5678", "+2348012345678"],
    ["08012345678", "+2348012345678"],
    ["+234 703-123-4567", "+2347031234567"],
  ])("normalises %s", (input, out) => expect(normaliseNigerianPhone(input)).toBe(out));
  it.each(["12345", "6012345678", "080123456789"])("rejects %s", (input) => expect(normaliseNigerianPhone(input)).toBeNull());
  it("checks emails", () => {
    expect(isValidEmail("ada@example.com")).toBe(true);
    expect(isValidEmail("ada@example")).toBe(false);
  });
  it("parses the method setting, defaulting to email", () => {
    expect(parseSignInMethods(undefined)).toEqual(["email"]);
    expect(parseSignInMethods("phone, Email,google,phone,sms")).toEqual(["phone", "email", "google"]);
    expect(parseSignInMethods("nonsense")).toEqual(["email"]);
  });
  it("maps apply slugs", () => {
    expect(roleFromApplySlug("fruit-and-blend")).toBe("fruit_and_blend");
    expect(roleFromApplySlug("admin")).toBeNull();
  });
});

describe("nav highlighting", () => {
  it("keeps the first tab exact and others by prefix", () => {
    expect(isActive("/chef/orders", "/chef", true)).toBe(false);
    expect(isActive("/chef/orders/12", "/chef/orders", false)).toBe(true);
    expect(isActive("/", "/", true)).toBe(true);
  });
});
