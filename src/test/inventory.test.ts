import { describe, expect, it } from "vitest";

import { canAccessSection } from "@/lib/admin/access";
import {
  apiClientInputSchema,
  availableUnits,
  inventoryCapabilities,
  locationInputSchema,
} from "@/lib/admin/inventory";

describe("inventory roles map onto the existing roles", () => {
  it("treats the super admin as Owner with every inventory permission", () => {
    expect(inventoryCapabilities("super_admin")).toEqual({
      label: "Owner",
      view: true,
      moveStock: true,
      manageLocations: true,
      reverseMovements: true,
      viewApiKeys: true,
      manageApiKeys: true,
    });
  });

  it("treats the admin as Inventory Manager without API key control", () => {
    const admin = inventoryCapabilities("admin");
    expect(admin.label).toBe("Inventory Manager");
    expect(admin.manageLocations).toBe(true);
    expect(admin.reverseMovements).toBe(true);
    expect(admin.manageApiKeys).toBe(false);
  });

  it("treats the editor as Warehouse Staff who may only move stock", () => {
    const editor = inventoryCapabilities("editor");
    expect(editor.label).toBe("Warehouse Staff");
    expect(editor.moveStock).toBe(true);
    expect(editor.manageLocations).toBe(false);
    expect(editor.reverseMovements).toBe(false);
    expect(editor.viewApiKeys).toBe(false);
  });

  it("treats the order manager as a Viewer who can change nothing", () => {
    const viewer = inventoryCapabilities("order_manager");
    expect(viewer.label).toBe("Viewer");
    expect(viewer.view).toBe(true);
    expect(viewer.moveStock).toBe(false);
    expect(viewer.manageLocations).toBe(false);
    expect(viewer.reverseMovements).toBe(false);
    expect(viewer.viewApiKeys).toBe(false);
    expect(viewer.manageApiKeys).toBe(false);
    expect(canAccessSection("order_manager", "inventory")).toBe(true);
  });
});

describe("available stock", () => {
  it("is on hand minus reserved", () => {
    expect(availableUnits(8, 3)).toBe(5);
  });

  it("is never negative", () => {
    expect(availableUnits(2, 5)).toBe(0);
  });
});

describe("stock location input", () => {
  const valid = {
    code: "ctg-01",
    name: " Chattogram Depot ",
    sort_order: 1,
    is_active: true,
    is_default: false,
  };

  it("tidies the code and name", () => {
    expect(locationInputSchema.parse(valid)).toMatchObject({
      code: "CTG-01",
      name: "Chattogram Depot",
    });
  });

  it("refuses a one-character code and a negative order", () => {
    expect(locationInputSchema.safeParse({ ...valid, code: "x" }).success).toBe(false);
    expect(locationInputSchema.safeParse({ ...valid, sort_order: -1 }).success).toBe(false);
  });

  it("refuses an inactive default location", () => {
    expect(
      locationInputSchema.safeParse({ ...valid, is_active: false, is_default: true }).success,
    ).toBe(false);
  });
});

describe("API key input", () => {
  it("needs a name and at least one known permission", () => {
    expect(
      apiClientInputSchema.safeParse({ name: "Storefront", scopes: ["availability:read"] }).success,
    ).toBe(true);
    expect(apiClientInputSchema.safeParse({ name: "Storefront", scopes: [] }).success).toBe(false);
    expect(
      apiClientInputSchema.safeParse({ name: "Storefront", scopes: ["everything"] }).success,
    ).toBe(false);
    expect(
      apiClientInputSchema.safeParse({ name: "S", scopes: ["availability:read"] }).success,
    ).toBe(false);
  });
});
