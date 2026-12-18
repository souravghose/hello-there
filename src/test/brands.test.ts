import { describe, expect, it } from "vitest";

import { brandInputSchema, emptyBrand } from "@/lib/admin/brands";

function validBrand() {
  return {
    ...emptyBrand(),
    name: "ANDRESSCO Studio",
    slug: "andressco-studio",
    website_url: "https://andressco.example",
    contact_email: "studio@andressco.example",
  };
}

describe("brand rules", () => {
  it("accepts a complete active brand", () => {
    expect(brandInputSchema.safeParse(validBrand()).success).toBe(true);
  });

  it("allows optional website and contact details to remain empty", () => {
    const input = { ...validBrand(), website_url: "", contact_email: "" };
    expect(brandInputSchema.safeParse(input).success).toBe(true);
  });

  it("requires a complete HTTP website address", () => {
    const input = { ...validBrand(), website_url: "andressco.example" };
    expect(brandInputSchema.safeParse(input).success).toBe(false);
  });

  it("refuses a malformed contact email", () => {
    const input = { ...validBrand(), contact_email: "not-an-email" };
    expect(brandInputSchema.safeParse(input).success).toBe(false);
  });

  it("refuses a negative display order", () => {
    const input = { ...validBrand(), sort_order: -1 };
    expect(brandInputSchema.safeParse(input).success).toBe(false);
  });
});
