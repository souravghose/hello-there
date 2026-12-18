import { describe, expect, it } from "vitest";
import {
  categoryInputSchema,
  categorySeoSlug,
  descendantIds,
  emptyCategory,
  flattenCategoryTree,
} from "@/lib/admin/categories";
import type { CategoryRecord } from "@/lib/admin/categories";

function category(
  id: string,
  name: string,
  parent_id: string | null,
  sort_order = 0,
): CategoryRecord {
  return {
    id,
    name,
    slug: categorySeoSlug(name),
    description: null,
    parent_id,
    parent_name: null,
    image_url: null,
    image_storage_path: null,
    sort_order,
    is_active: true,
    is_featured: false,
    archived_at: null,
    seo_title: null,
    seo_description: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
    child_count: 0,
    product_count: 0,
  };
}

const root = "00000000-0000-4000-8000-000000000001";
const child = "00000000-0000-4000-8000-000000000002";
const grandchild = "00000000-0000-4000-8000-000000000003";

describe("category hierarchy", () => {
  it("collects descendants at any depth without imposing one nesting level", () => {
    const rows = [
      category(root, "Clothing", null),
      category(child, "Hoodies", root),
      category(grandchild, "Oversized", child),
    ];
    expect([...descendantIds(rows, root)]).toEqual([child, grandchild]);
  });
  it("collapses and expands children while retaining depth", () => {
    const rows = [category(root, "Clothing", null), category(child, "Hoodies", root)];
    expect(flattenCategoryTree(rows, new Set(), "order")).toHaveLength(1);
    const expanded = flattenCategoryTree(rows, new Set([root]), "order");
    expect(expanded).toHaveLength(2);
    expect(expanded[1]?.depth).toBe(1);
  });
  it("orders siblings by display order", () => {
    const rows = [
      category(root, "Clothing", null),
      category(child, "Second", root, 20),
      category(grandchild, "First", root, 10),
    ];
    expect(flattenCategoryTree(rows, new Set([root]), "order").map((item) => item.name)).toEqual([
      "Clothing",
      "First",
      "Second",
    ]);
  });
});

describe("category validation", () => {
  it("accepts a valid top-level category", () => {
    expect(
      categoryInputSchema.safeParse({
        ...emptyCategory(),
        name: "Winter jackets",
        slug: "winter-jackets",
      }).success,
    ).toBe(true);
  });
  it("rejects an unsafe slug", () => {
    expect(
      categoryInputSchema.safeParse({
        ...emptyCategory(),
        name: "Jackets",
        slug: "Winter Jackets!",
      }).success,
    ).toBe(false);
  });
  it("rejects negative display order", () => {
    expect(
      categoryInputSchema.safeParse({
        ...emptyCategory(),
        name: "Jackets",
        slug: "jackets",
        sort_order: -1,
      }).success,
    ).toBe(false);
  });
});
