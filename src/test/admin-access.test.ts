import { describe, expect, it } from "vitest";

import { canAccessSection, parseAdminRole, sectionsForRole } from "@/lib/admin/access";

const keys = (role: Parameters<typeof sectionsForRole>[0]) =>
  sectionsForRole(role).map((section) => section.key);

describe("admin section access", () => {
  it("shows Admin Management to the super admin only", () => {
    expect(canAccessSection("super_admin", "admin-management")).toBe(true);
    expect(canAccessSection("admin", "admin-management")).toBe(false);
    expect(canAccessSection("editor", "admin-management")).toBe(false);
    expect(canAccessSection("order_manager", "admin-management")).toBe(false);
  });

  it("limits the order manager to orders, customers and view-only inventory", () => {
    expect(keys("order_manager")).toEqual(["overview", "inventory", "orders", "customers"]);
  });

  it("gives the editor products and content but no orders, customers or settings", () => {
    const editor = keys("editor");
    expect(editor).toEqual(
      expect.arrayContaining([
        "products",
        "categories",
        "brands",
        "inventory",
        "shop-pages",
        "media",
        "reviews",
      ]),
    );
    for (const hidden of ["orders", "customers", "discounts", "analytics", "settings"]) {
      expect(editor).not.toContain(hidden);
    }
  });

  it("gives the admin store operations", () => {
    expect(keys("admin")).toEqual(
      expect.arrayContaining(["products", "orders", "customers", "discounts", "settings"]),
    );
  });

  it("refuses anything that is not a known role", () => {
    expect(parseAdminRole("super_admin")).toBe("super_admin");
    expect(parseAdminRole("owner")).toBeNull();
    expect(parseAdminRole(null)).toBeNull();
    expect(parseAdminRole(undefined)).toBeNull();
  });
});
