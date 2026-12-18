import { beforeEach, describe, expect, it, vi } from "vitest";
import { inventoryProductsQuery } from "@/lib/admin/inventory";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/external-supabase/client", () => ({ getSupabase: () => ({ from }) }));

describe("inventory product reads", () => {
  beforeEach(() => from.mockReset());

  it("pages variants and preserves catalog primary images and reservations across locations", async () => {
    const productId = "20000000-0000-4000-8000-000000000001";
    const range = vi.fn().mockResolvedValue({
      data: [
        {
          id: "30000000-0000-4000-8000-000000000001",
          product_id: productId,
          sku: "TEST-SKU",
          color: "Maroon",
          size: "M",
          stock_quantity: 8,
          low_stock_threshold: 5,
          is_active: true,
          track_inventory: true,
          updated_at: "2026-12-17T12:00:00Z",
          stock_balances: [{ reserved: 1 }, { reserved: 2 }],
        },
      ],
      error: null,
      count: 30,
    });
    const order = vi.fn();
    order.mockReturnValue({ order, range });
    const imageUrl = "https://example.test/primary-image.png";
    const filter = vi.fn().mockResolvedValue({
      data: [
        {
          id: productId,
          name: "Test Hoodie",
          category_name: "Hoodies",
          image_url: imageUrl,
          image_alt: "Primary image",
        },
      ],
      error: null,
    });
    from.mockImplementation((table: string) => ({
      select: () => (table === "product_variants" ? { order } : { in: filter }),
    }));
    const options = inventoryProductsQuery(2);
    const result = await options.queryFn!({} as never);
    expect(range).toHaveBeenCalledWith(25, 49);
    expect(filter).toHaveBeenCalledWith("id", [productId]);
    expect(result.total).toBe(30);
    expect(result.rows[0]?.reserved).toBe(3);
    expect(result.rows[0]?.product?.image_url).toBe(imageUrl);
  });

  it("does not request product images for an empty inventory page", async () => {
    const order = vi.fn();
    order.mockReturnValue({ order, range: async () => ({ data: [], error: null, count: 0 }) });
    from.mockReturnValue({ select: () => ({ order }) });
    const result = await inventoryProductsQuery(1).queryFn!({} as never);
    expect(result.rows).toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });
});
