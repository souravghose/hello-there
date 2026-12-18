import { describe, expect, it } from "vitest";
import { productInputSchema, slugify } from "@/lib/admin/products";

function validInput() {
  return {
    name: "Everyday Hoodie",
    slug: "everyday-hoodie",
    short_description: "Warm cotton hoodie",
    description: "A full product description",
    product_type: "Hoodies",
    category_id: "none",
    brand_id: "none",
    regular_price: "2500",
    sale_price: "2000",
    cost_price: "1200",
    currency: "BDT",
    status: "draft" as const,
    seo_title: "Everyday Hoodie",
    seo_description: "Warm cotton hoodie for winter",
    variants: [
      {
        sku: "AND-HOODIE-BLK-M",
        color: "Black",
        size: "M",
        barcode: "",
        price_override: "",
        stock_quantity: "3",
        low_stock_threshold: "5",
        is_active: true,
        track_inventory: true,
        allow_backorders: false,
      },
    ],
    images: [],
  };
}

describe("product rules", () => {
  it("creates a URL-friendly slug from a fashion product name", () => {
    expect(slugify("  Oversized T-Shirt — Black  ")).toBe("oversized-t-shirt-black");
  });

  it("accepts a valid BDT product with stock and a sale", () => {
    expect(productInputSchema.safeParse(validInput()).success).toBe(true);
  });

  it("refuses a sale price above the regular price", () => {
    const input = { ...validInput(), sale_price: "2500.01" };
    expect(productInputSchema.safeParse(input).success).toBe(false);
  });

  it("refuses negative stock even when backorders are allowed", () => {
    const input = validInput();
    input.variants[0]!.allow_backorders = true;
    input.variants[0]!.stock_quantity = "-1";
    expect(productInputSchema.safeParse(input).success).toBe(false);
  });

  it("refuses duplicate SKUs within one product", () => {
    const input = validInput();
    input.variants.push({ ...input.variants[0]!, size: "L" });
    expect(productInputSchema.safeParse(input).success).toBe(false);
  });

  it("allows a custom product type beyond the suggested fashion types", () => {
    const input = { ...validInput(), product_type: "Limited capsule" };
    expect(productInputSchema.safeParse(input).success).toBe(true);
  });
});
