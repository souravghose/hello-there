import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { getSupabase } from "@/integrations/external-supabase/client";
import { slugify } from "@/lib/admin/products";

export const categorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  parent_id: z.string().uuid().nullable(),
  parent_name: z.string().nullable(),
  image_url: z.string().nullable(),
  image_storage_path: z.string().nullable(),
  sort_order: z.number(),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  archived_at: z.string().nullable(),
  seo_title: z.string().nullable(),
  seo_description: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  child_count: z.number(),
  product_count: z.number(),
});
export type CategoryRecord = z.infer<typeof categorySchema>;

export const categoryStatsSchema = z.object({
  total: z.number(),
  top_level: z.number(),
  subcategories: z.number(),
  featured: z.number(),
  visible: z.number(),
});

export function categoryListQuery() {
  return queryOptions({
    queryKey: ["admin-categories"],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("admin_category_catalog")
        .select("*")
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return z.array(categorySchema).parse(data ?? []);
    },
  });
}

export function categoryStatsQuery() {
  return queryOptions({
    queryKey: ["admin-category-stats"],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc("category_stats");
      if (error) throw error;
      return categoryStatsSchema.parse(data);
    },
  });
}

export const categoryProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.string(),
  regular_price: z.number(),
  sale_price: z.number().nullable(),
  currency: z.string(),
  image_url: z.string().nullable(),
  inventory_units: z.number(),
  updated_at: z.string(),
});
export type CategoryProduct = z.infer<typeof categoryProductSchema>;
export function categoryProductsQuery(categoryId: string) {
  return queryOptions({
    queryKey: ["admin-category-products", categoryId],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("admin_product_catalog")
        .select(
          "id,name,slug,status,regular_price,sale_price,currency,image_url,inventory_units,updated_at",
        )
        .eq("category_id", categoryId)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return z.array(categoryProductSchema).parse(data ?? []);
    },
  });
}

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters.").max(100),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens."),
  description: z.string().max(3000),
  parent_id: z.string().uuid().nullable(),
  image_url: z.string().nullable(),
  image_storage_path: z.string().nullable(),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  sort_order: z.number().int().min(0, "Display order cannot be negative."),
  seo_title: z.string().max(60),
  seo_description: z.string().max(160),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export function emptyCategory(parent_id: string | null = null): CategoryInput {
  return {
    name: "",
    slug: "",
    description: "",
    parent_id,
    image_url: null,
    image_storage_path: null,
    is_active: true,
    is_featured: false,
    sort_order: 0,
    seo_title: "",
    seo_description: "",
  };
}

export async function saveCategory(id: string, input: CategoryInput) {
  const payload = categoryInputSchema.parse(input);
  const { error } = await getSupabase().rpc("save_category", {
    _category_id: id,
    _payload: payload,
  });
  if (error) throw error;
}

export async function updateCategory(
  id: string,
  patch: {
    is_active?: boolean;
    is_featured?: boolean;
    archived_at?: string | null;
    sort_order?: number;
  },
) {
  const { error } = await getSupabase().from("categories").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteCategory(id: string, reassignTo: string | null) {
  const { error } = await getSupabase().rpc("delete_category", {
    _category_id: id,
    _reassign_to: reassignTo,
  });
  if (error) throw error;
}

export function descendantIds(categories: CategoryRecord[], id: string) {
  const result = new Set<string>();
  const visit = (parentId: string) => {
    for (const category of categories.filter((item) => item.parent_id === parentId)) {
      if (result.has(category.id)) continue;
      result.add(category.id);
      visit(category.id);
    }
  };
  visit(id);
  return result;
}

export type CategoryNode = CategoryRecord & { depth: number };
export function flattenCategoryTree(
  categories: CategoryRecord[],
  expanded: Set<string>,
  sort: string,
): CategoryNode[] {
  const byParent = new Map<string | null, CategoryRecord[]>();
  for (const category of categories) {
    const siblings = byParent.get(category.parent_id) ?? [];
    siblings.push(category);
    byParent.set(category.parent_id, siblings);
  }
  const compare = (a: CategoryRecord, b: CategoryRecord) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "created") return b.created_at.localeCompare(a.created_at);
    if (sort === "updated") return b.updated_at.localeCompare(a.updated_at);
    if (sort === "products")
      return b.product_count - a.product_count || a.name.localeCompare(b.name);
    return a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  };
  const result: CategoryNode[] = [];
  const visited = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    for (const category of (byParent.get(parentId) ?? []).sort(compare)) {
      if (visited.has(category.id)) continue;
      visited.add(category.id);
      result.push({ ...category, depth });
      if (expanded.has(category.id)) visit(category.id, depth + 1);
      else {
        const markDescendants = (parentId: string) => {
          for (const child of byParent.get(parentId) ?? []) {
            visited.add(child.id);
            markDescendants(child.id);
          }
        };
        markDescendants(category.id);
      }
    }
  };
  visit(null, 0);
  // Preserve access to orphaned records instead of silently dropping them.
  for (const category of categories)
    if (!visited.has(category.id)) result.push({ ...category, depth: 0 });
  return result;
}

export function categorySeoSlug(name: string) {
  return slugify(name);
}
