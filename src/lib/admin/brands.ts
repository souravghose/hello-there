import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { getSupabase } from "@/integrations/external-supabase/client";

export const brandSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  logo_url: z.string().nullable(),
  logo_storage_path: z.string().nullable(),
  website_url: z.string().nullable(),
  contact_email: z.string().nullable(),
  contact_phone: z.string().nullable(),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  sort_order: z.number().int(),
  seo_title: z.string().nullable(),
  seo_description: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  product_count: z.number().int().nonnegative(),
  published_product_count: z.number().int().nonnegative(),
  inventory_units: z.number().int().nonnegative(),
});
export type BrandRecord = z.infer<typeof brandSchema>;

export const brandStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  featured: z.number().int().nonnegative(),
  branded_products: z.number().int().nonnegative(),
  inventory_units: z.number().int().nonnegative(),
});

export function brandListQuery() {
  return queryOptions({
    queryKey: ["admin", "brands"],
    queryFn: async (): Promise<BrandRecord[]> => {
      const { data, error } = await getSupabase()
        .from("admin_brand_catalog")
        .select("*")
        .order("sort_order")
        .order("name");
      if (error) throw new Error(error.message);
      return z.array(brandSchema).parse(data ?? []);
    },
  });
}

export function brandStatsQuery() {
  return queryOptions({
    queryKey: ["admin", "brand-stats"],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc("brand_stats");
      if (error) throw new Error(error.message);
      return brandStatsSchema.parse(data);
    },
  });
}

const brandOptionSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  is_active: z.boolean(),
});
export type BrandOption = z.infer<typeof brandOptionSchema>;

export const brandOptionsQuery = queryOptions({
  queryKey: ["admin", "brand-options"],
  queryFn: async (): Promise<BrandOption[]> => {
    const { data, error } = await getSupabase()
      .from("brands")
      .select("id, name, is_active")
      .order("sort_order")
      .order("name")
      .limit(500);
    if (error) throw new Error(error.message);
    return z.array(brandOptionSchema).parse(data ?? []);
  },
});

export const brandProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.string(),
  regular_price: z.coerce.number(),
  sale_price: z.coerce.number().nullable(),
  currency: z.string(),
  image_url: z.string().nullable(),
  inventory_units: z.number().int().nonnegative(),
  updated_at: z.string(),
});
export type BrandProduct = z.infer<typeof brandProductSchema>;

export function brandProductsQuery(brandId: string) {
  return queryOptions({
    queryKey: ["admin", "brand-products", brandId],
    queryFn: async (): Promise<BrandProduct[]> => {
      const { data, error } = await getSupabase()
        .from("admin_product_catalog")
        .select(
          "id,name,slug,status,regular_price,sale_price,currency,image_url,inventory_units,updated_at",
        )
        .eq("brand_id", brandId)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return z.array(brandProductSchema).parse(data ?? []);
    },
  });
}

export const brandInputSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters.").max(120),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens."),
  description: z.string().max(3000, "Keep the description under 3,000 characters."),
  logo_url: z.string().url().nullable(),
  logo_storage_path: z.string().nullable(),
  website_url: z
    .string()
    .max(300)
    .refine(
      (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
      "Enter a complete address starting with http:// or https://.",
    ),
  contact_email: z
    .string()
    .max(200)
    .refine(
      (value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Enter a valid email address.",
    ),
  contact_phone: z.string().max(50),
  is_active: z.boolean(),
  is_featured: z.boolean(),
  sort_order: z.number().int().min(0, "Display order cannot be negative."),
  seo_title: z.string().max(60, "Keep the SEO title under 60 characters."),
  seo_description: z.string().max(160, "Keep the meta description under 160 characters."),
});
export type BrandInput = z.infer<typeof brandInputSchema>;

export function emptyBrand(): BrandInput {
  return {
    name: "",
    slug: "",
    description: "",
    logo_url: null,
    logo_storage_path: null,
    website_url: "",
    contact_email: "",
    contact_phone: "",
    is_active: true,
    is_featured: false,
    sort_order: 0,
    seo_title: "",
    seo_description: "",
  };
}

export async function saveBrand(id: string, input: BrandInput): Promise<string> {
  const payload = brandInputSchema.parse(input);
  const { data, error } = await getSupabase().rpc("save_brand", {
    _brand_id: id,
    _payload: payload,
  });
  if (error) throw new Error(error.message);
  return z.string().uuid().parse(data);
}

export async function updateBrand(
  id: string,
  patch: { is_active?: boolean; is_featured?: boolean; sort_order?: number },
) {
  const { error } = await getSupabase().from("brands").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteBrand(id: string, reassignTo: string | null) {
  const { error } = await getSupabase().rpc("delete_brand", {
    _brand_id: id,
    _reassign_to: reassignTo,
  });
  if (error) throw new Error(error.message);
}

export async function assignProductBrand(ids: string[], brandId: string): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await getSupabase()
    .from("products")
    .update({ brand_id: brandId === "none" ? null : brandId })
    .in("id", ids);
  if (error) throw new Error(error.message);
}
