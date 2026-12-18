import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { getSupabase } from "@/integrations/external-supabase/client";

export const PRODUCT_TYPES = [
  "T-shirts",
  "Oversized T-shirts",
  "Hoodies",
  "Oversized hoodies",
  "Sweatshirts",
  "Sweatpants",
  "Joggers",
  "Tracksuits",
  "Winter jackets",
  "Winter accessories",
] as const;

export const PRODUCT_STATUSES = ["draft", "published", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

const catalogProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  short_description: z.string().nullable(),
  description: z.string().nullable(),
  product_type: z.string(),
  category_id: z.string().uuid().nullable(),
  category_name: z.string().nullable(),
  brand_id: z.string().uuid().nullable(),
  brand_name: z.string().nullable(),
  regular_price: z.coerce.number(),
  sale_price: z.coerce.number().nullable(),
  cost_price: z.coerce.number().nullable(),
  currency: z.string(),
  status: z.enum(PRODUCT_STATUSES),
  is_featured: z.boolean(),
  seo_title: z.string().nullable(),
  seo_description: z.string().nullable(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  image_url: z.string().nullable(),
  image_alt: z.string().nullable(),
  skus: z.string().nullable(),
  variant_count: z.number().int().nonnegative(),
  inventory_units: z.number().int().nonnegative(),
  low_stock: z.boolean(),
  out_of_stock: z.boolean(),
});
export type CatalogProduct = z.infer<typeof catalogProductSchema>;

const productStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  active: z.number().int().nonnegative(),
  draft: z.number().int().nonnegative(),
  archived: z.number().int().nonnegative(),
  low_stock: z.number().int().nonnegative(),
  out_of_stock: z.number().int().nonnegative(),
  inventory_units: z.number().int().nonnegative(),
});
export type ProductStats = z.infer<typeof productStatsSchema>;

export const productStatsQuery = queryOptions({
  queryKey: ["admin", "product-stats"],
  queryFn: async (): Promise<ProductStats> => {
    const { data, error } = await getSupabase().rpc("product_catalog_stats");
    if (error) throw new Error(error.message);
    return productStatsSchema.parse(data);
  },
});

const categorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  parent_id: z.string().uuid().nullable(),
  is_active: z.boolean(),
});
export type CategoryOption = z.infer<typeof categorySchema>;

export const categoryOptionsQuery = queryOptions({
  queryKey: ["admin", "category-options"],
  queryFn: async (): Promise<CategoryOption[]> => {
    const { data, error } = await getSupabase()
      .from("categories")
      .select("id, name, parent_id, is_active")
      .is("archived_at", null)
      .order("sort_order")
      .order("name")
      .limit(500);
    if (error) throw new Error(error.message);
    return z.array(categorySchema).parse(data);
  },
});

export const productTypeOptionsQuery = queryOptions({
  queryKey: ["admin", "product-type-options"],
  queryFn: async (): Promise<string[]> => {
    const { data, error } = await getSupabase()
      .from("products")
      .select("product_type")
      .order("product_type")
      .limit(500);
    if (error) throw new Error(error.message);
    const values = z.array(z.object({ product_type: z.string() })).parse(data ?? []);
    return [...new Set(values.map((value) => value.product_type))].sort();
  },
});

export type ProductSort =
  | "newest"
  | "oldest"
  | "name"
  | "price_asc"
  | "price_desc"
  | "inventory_high"
  | "inventory_low"
  | "updated";

export type ProductFilters = {
  search: string;
  category: string;
  brand: string;
  status: string;
  stock: string;
  productType: string;
  sort: ProductSort;
};

export const DEFAULT_PRODUCT_FILTERS: ProductFilters = {
  search: "",
  category: "all",
  brand: "all",
  status: "all",
  stock: "all",
  productType: "all",
  sort: "newest",
};

function cleanSearch(value: string): string {
  return value
    .replace(/[%,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

type CatalogQuery<T> = {
  or: (filter: string) => T;
  eq: (column: string, value: unknown) => T;
  order: (column: string, options: { ascending: boolean }) => T;
};

function applyFilters<T extends CatalogQuery<T>>(query: T, filters: ProductFilters): T {
  const search = cleanSearch(filters.search);
  if (search) {
    const pattern = `%${search}%`;
    query = query.or(
      `name.ilike.${pattern},skus.ilike.${pattern},short_description.ilike.${pattern},description.ilike.${pattern}`,
    );
  }
  if (filters.category !== "all") query = query.eq("category_id", filters.category);
  if (filters.brand !== "all") query = query.eq("brand_id", filters.brand);
  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.productType !== "all") query = query.eq("product_type", filters.productType);
  if (filters.stock === "low") query = query.eq("low_stock", true);
  if (filters.stock === "out") query = query.eq("out_of_stock", true);
  if (filters.stock === "in") query = query.eq("out_of_stock", false);
  return query;
}

function applySort<T extends CatalogQuery<T>>(query: T, sort: ProductSort): T {
  switch (sort) {
    case "oldest":
      return query.order("created_at", { ascending: true });
    case "name":
      return query.order("name", { ascending: true });
    case "price_asc":
      return query.order("regular_price", { ascending: true });
    case "price_desc":
      return query.order("regular_price", { ascending: false });
    case "inventory_high":
      return query.order("inventory_units", { ascending: false });
    case "inventory_low":
      return query.order("inventory_units", { ascending: true });
    case "updated":
      return query.order("updated_at", { ascending: false });
    default:
      return query.order("created_at", { ascending: false });
  }
}

export type ProductPage = { products: CatalogProduct[]; count: number };

export async function fetchProductPage(
  filters: ProductFilters,
  page: number,
  perPage: number,
): Promise<ProductPage> {
  const from = page * perPage;
  let query = getSupabase().from("admin_product_catalog").select("*", { count: "exact" });
  query = applySort(applyFilters(query, filters), filters.sort).range(from, from + perPage - 1);
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { products: z.array(catalogProductSchema).parse(data ?? []), count: count ?? 0 };
}

export function productListQuery(filters: ProductFilters, page: number, perPage: number) {
  return queryOptions({
    queryKey: ["admin", "products", filters, page, perPage],
    queryFn: () => fetchProductPage(filters, page, perPage),
    placeholderData: (previous) => previous,
  });
}

const imageSchema = z.object({
  id: z.string().uuid(),
  product_id: z.string().uuid(),
  url: z.string().url(),
  storage_path: z.string().nullable(),
  alt_text: z.string().nullable(),
  sort_order: z.number().int(),
  is_primary: z.boolean(),
});
const variantSchema = z.object({
  id: z.string().uuid(),
  product_id: z.string().uuid(),
  sku: z.string(),
  color: z.string().nullable(),
  size: z.string().nullable(),
  barcode: z.string().nullable(),
  price_override: z.coerce.number().nullable(),
  stock_quantity: z.number().int().nonnegative(),
  low_stock_threshold: z.number().int().nonnegative(),
  is_active: z.boolean(),
  track_inventory: z.boolean(),
  allow_backorders: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ProductImage = z.infer<typeof imageSchema>;
export type ProductVariant = z.infer<typeof variantSchema>;
export type ProductDetail = CatalogProduct & {
  images: ProductImage[];
  variants: ProductVariant[];
};

export async function fetchProductDetail(id: string): Promise<ProductDetail> {
  const supabase = getSupabase();
  const [productResult, imagesResult, variantsResult] = await Promise.all([
    supabase.from("admin_product_catalog").select("*").eq("id", id).single(),
    supabase
      .from("product_images")
      .select("id, product_id, url, storage_path, alt_text, sort_order, is_primary")
      .eq("product_id", id)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("product_variants")
      .select(
        "id, product_id, sku, color, size, barcode, price_override, stock_quantity, low_stock_threshold, is_active, track_inventory, allow_backorders, created_at, updated_at",
      )
      .eq("product_id", id)
      .order("created_at"),
  ]);
  if (productResult.error) throw new Error(productResult.error.message);
  if (imagesResult.error) throw new Error(imagesResult.error.message);
  if (variantsResult.error) throw new Error(variantsResult.error.message);
  return {
    ...catalogProductSchema.parse(productResult.data),
    images: z.array(imageSchema).parse(imagesResult.data ?? []),
    variants: z.array(variantSchema).parse(variantsResult.data ?? []),
  };
}

export function productDetailQuery(id: string) {
  return queryOptions({
    queryKey: ["admin", "product", id],
    queryFn: () => fetchProductDetail(id),
  });
}

export type VariantInput = {
  id?: string | undefined;
  sku: string;
  color: string;
  size: string;
  barcode: string;
  price_override: string;
  stock_quantity: string;
  low_stock_threshold: string;
  is_active: boolean;
  track_inventory: boolean;
  allow_backorders: boolean;
};

export type ImageInput = {
  id?: string | undefined;
  url: string;
  storage_path: string | null;
  alt_text: string;
  is_primary: boolean;
};

export type ProductInput = {
  name: string;
  slug: string;
  short_description: string;
  description: string;
  product_type: string;
  category_id: string;
  brand_id: string;
  regular_price: string;
  sale_price: string;
  cost_price: string;
  currency: string;
  status: ProductStatus;
  seo_title: string;
  seo_description: string;
  variants: VariantInput[];
  images: ImageInput[];
};

const nonNegativeNumber = (label: string) =>
  z
    .string()
    .refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0), {
      message: `${label} must be zero or more`,
    });

export const productInputSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a product name"),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens"),
    short_description: z.string().max(300, "Keep the short description under 300 characters"),
    description: z.string(),
    product_type: z.string().trim().min(1, "Enter a product type"),
    category_id: z.string(),
    brand_id: z.string(),
    regular_price: z
      .string()
      .refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0, {
        message: "Enter a valid regular price",
      }),
    sale_price: nonNegativeNumber("Sale price"),
    cost_price: nonNegativeNumber("Cost price"),
    currency: z.string().regex(/^[A-Z]{3}$/, "Use a three-letter currency code"),
    status: z.enum(PRODUCT_STATUSES),
    seo_title: z.string().max(70, "Keep the SEO title under 70 characters"),
    seo_description: z.string().max(170, "Keep the meta description under 170 characters"),
    variants: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          sku: z.string().trim().min(1, "Every inventory item needs a SKU"),
          color: z.string(),
          size: z.string(),
          barcode: z.string(),
          price_override: nonNegativeNumber("Variant price"),
          stock_quantity: z
            .string()
            .refine((value) => /^\d+$/.test(value), "Stock must be a whole number of zero or more"),
          low_stock_threshold: z
            .string()
            .refine(
              (value) => /^\d+$/.test(value),
              "Threshold must be a whole number of zero or more",
            ),
          is_active: z.boolean(),
          track_inventory: z.boolean(),
          allow_backorders: z.boolean(),
        }),
      )
      .min(1, "Keep at least one inventory item"),
    images: z.array(
      z.object({
        id: z.string().uuid().optional(),
        url: z.string().url(),
        storage_path: z.string().nullable(),
        alt_text: z.string(),
        is_primary: z.boolean(),
      }),
    ),
  })
  .superRefine((value, context) => {
    if (value.sale_price !== "" && Number(value.sale_price) > Number(value.regular_price)) {
      context.addIssue({
        code: "custom",
        path: ["sale_price"],
        message: "Sale price cannot exceed regular price",
      });
    }
    const skus = value.variants.map((variant) => variant.sku.trim().toLowerCase());
    if (new Set(skus).size !== skus.length) {
      context.addIssue({ code: "custom", path: ["variants"], message: "Each SKU must be unique" });
    }
  });

export async function saveProduct(id: string, input: ProductInput): Promise<string> {
  const payload = {
    ...input,
    category_id: input.category_id === "none" ? "" : input.category_id,
    brand_id: input.brand_id === "none" ? "" : input.brand_id,
    images: input.images.map((image, index) => ({ ...image, sort_order: index })),
  };
  const { data, error } = await getSupabase().rpc("save_product", {
    _product_id: id,
    _payload: payload,
  });
  if (error) throw new Error(error.message);
  return z.string().uuid().parse(data);
}

export async function setProductStatus(ids: string[], status: ProductStatus): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await getSupabase()
    .from("products")
    .update({
      status,
      ...(status === "published" ? { published_at: new Date().toISOString() } : {}),
    })
    .in("id", ids);
  if (error) throw new Error(error.message);
}

export async function assignProductCategory(ids: string[], categoryId: string): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await getSupabase()
    .from("products")
    .update({ category_id: categoryId === "none" ? null : categoryId })
    .in("id", ids);
  if (error) throw new Error(error.message);
}

export async function deleteProducts(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await getSupabase().from("products").delete().in("id", ids);
  // Stock ledger rows are permanent, so a product that has ever held stock cannot be removed.
  if (error?.code === "23503")
    throw new Error(
      "A product with stock history cannot be deleted, because stock records are permanent. Set it to draft or archived instead.",
    );
  if (error) throw new Error(error.message);
}

function csvCell(value: string | number | null): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function exportProducts(filters: ProductFilters): Promise<string> {
  const rows: CatalogProduct[] = [];
  const batchSize = 500;
  for (let from = 0; ; from += batchSize) {
    let query = getSupabase().from("admin_product_catalog").select("*");
    query = applySort(applyFilters(query, filters), filters.sort).range(from, from + batchSize - 1);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const batch = z.array(catalogProductSchema).parse(data ?? []);
    rows.push(...batch);
    if (batch.length < batchSize) break;
  }
  const header = [
    "Name",
    "Slug",
    "SKU",
    "Category",
    "Brand",
    "Type",
    "Status",
    "Regular price",
    "Sale price",
    "Currency",
    "Inventory",
    "Updated",
  ];
  const lines = rows.map((product) =>
    [
      product.name,
      product.slug,
      product.skus,
      product.category_name,
      product.brand_name,
      product.product_type,
      product.status,
      product.regular_price,
      product.sale_price,
      product.currency,
      product.inventory_units,
      product.updated_at,
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.map(csvCell).join(","), ...lines].join("\r\n");
}
