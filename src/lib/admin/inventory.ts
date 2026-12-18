import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { getSupabase } from "@/integrations/external-supabase/client";
import type { AdminRole } from "./access";

// Inventory roles map onto the existing administrator roles (owner's choice, 2026-12-17).
// This only decides what the interface shows; the database enforces the same rules
// (database/0008_inventory_foundation.sql): is_staff / can_manage_catalog / can_manage_store / is_super_admin.
export const INVENTORY_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Owner",
  admin: "Inventory Manager",
  editor: "Warehouse Staff",
  order_manager: "Viewer",
};

export type InventoryCapabilities = {
  label: string;
  view: boolean;
  moveStock: boolean;
  manageLocations: boolean;
  reverseMovements: boolean;
  viewApiKeys: boolean;
  manageApiKeys: boolean;
};

export function inventoryCapabilities(role: AdminRole): InventoryCapabilities {
  const manager = role === "super_admin" || role === "admin";
  return {
    label: INVENTORY_ROLE_LABELS[role],
    view: true,
    moveStock: manager || role === "editor",
    manageLocations: manager,
    reverseMovements: manager,
    viewApiKeys: manager,
    manageApiKeys: role === "super_admin",
  };
}

/** available = on hand − reserved. Never negative: the database refuses any change that would break it. */
export function availableUnits(onHand: number, reserved: number): number {
  return Math.max(0, onHand - reserved);
}

const inventoryVariantSchema = z.object({
  id: z.string().uuid(),
  product_id: z.string().uuid(),
  sku: z.string(),
  color: z.string().nullable(),
  size: z.string().nullable(),
  stock_quantity: z.number(),
  low_stock_threshold: z.number(),
  is_active: z.boolean(),
  track_inventory: z.boolean(),
  updated_at: z.string(),
  stock_balances: z.array(z.object({ reserved: z.number() })),
});
const inventoryProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  category_name: z.string().nullable(),
  image_url: z.string().nullable(),
  image_alt: z.string().nullable(),
});
export const INVENTORY_PAGE_SIZE = 25;

/** Page variants first, then reuse the catalog's primary-image selection. RLS protects both reads. */
export function inventoryProductsQuery(page: number) {
  return queryOptions({
    queryKey: ["admin", "inventory-products", page],
    queryFn: async () => {
      const client = getSupabase();
      const start = (page - 1) * INVENTORY_PAGE_SIZE;
      const {
        data,
        error,
        count: total,
      } = await client
        .from("product_variants")
        .select(
          "id, product_id, sku, color, size, stock_quantity, low_stock_threshold, is_active, track_inventory, updated_at, stock_balances(reserved)",
          { count: "exact" },
        )
        .order("updated_at", { ascending: false })
        .order("id")
        .range(start, start + INVENTORY_PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      const variants = z.array(inventoryVariantSchema).parse(data ?? []);
      const ids = [...new Set(variants.map((variant) => variant.product_id))];
      const products = new Map<string, z.infer<typeof inventoryProductSchema>>();
      if (ids.length) {
        const result = await client
          .from("admin_product_catalog")
          .select("id, name, category_name, image_url, image_alt")
          .in("id", ids);
        if (result.error) throw new Error(result.error.message);
        for (const product of z.array(inventoryProductSchema).parse(result.data ?? []))
          products.set(product.id, product);
      }
      return {
        total: total ?? 0,
        rows: variants.map((variant) => ({
          ...variant,
          product: products.get(variant.product_id) ?? null,
          reserved: variant.stock_balances.reduce((sum, balance) => sum + balance.reserved, 0),
        })),
      };
    },
  });
}

const count = z.number().int().nonnegative();

export const stockLocationSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  is_active: z.boolean(),
  is_default: z.boolean(),
  sort_order: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
  sku_count: count,
  on_hand: count,
  reserved: count,
  available: count,
  incoming: count,
  quarantine: count,
  in_transit: count,
});
export type StockLocation = z.infer<typeof stockLocationSchema>;

export function stockLocationsQuery() {
  return queryOptions({
    queryKey: ["admin", "stock-locations"],
    queryFn: async (): Promise<StockLocation[]> => {
      const { data, error } = await getSupabase()
        .from("stock_location_summary")
        .select("*")
        .order("sort_order")
        .order("name");
      if (error) throw new Error(error.message);
      return z.array(stockLocationSchema).parse(data ?? []);
    },
  });
}

/** Number of balances that do not equal the sum of their ledger rows. Zero means the books balance. */
export function stockIntegrityQuery() {
  return queryOptions({
    queryKey: ["admin", "stock-integrity"],
    queryFn: async (): Promise<number> => {
      const { data, error } = await getSupabase().rpc("stock_integrity_issues");
      if (error) throw new Error(error.message);
      return Array.isArray(data) ? data.length : 0;
    },
  });
}

export const LOCATION_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,11}$/;

export const locationInputSchema = z
  .object({
    code: z
      .string()
      .transform((value) => value.trim().toUpperCase())
      .pipe(
        z
          .string()
          .regex(
            LOCATION_CODE_PATTERN,
            "Use 2–12 capital letters, digits or hyphens, starting with a letter or digit.",
          ),
      ),
    name: z
      .string()
      .transform((value) => value.trim())
      .pipe(
        z
          .string()
          .min(2, "Enter a name of at least 2 characters.")
          .max(80, "Keep the name to 80 characters or fewer."),
      ),
    sort_order: z
      .number({ message: "Enter a whole number." })
      .int("Enter a whole number.")
      .min(0, "Display order cannot be negative."),
    is_active: z.boolean(),
    is_default: z.boolean(),
  })
  .refine((value) => value.is_active || !value.is_default, {
    path: ["is_active"],
    message: "The default location must stay active.",
  });
export type LocationInput = z.input<typeof locationInputSchema>;

export const emptyLocation: LocationInput = {
  code: "",
  name: "",
  sort_order: 0,
  is_active: true,
  is_default: false,
};

function friendlyLocationError(error: { code?: string; message: string }): Error {
  if (error.code === "23505") return new Error("Another location already uses that code or name.");
  if (error.code === "42501") return new Error("You are not allowed to change stock locations.");
  return new Error(error.message);
}

export async function saveLocation(id: string | null, input: LocationInput): Promise<void> {
  const values = locationInputSchema.parse(input);
  const supabase = getSupabase();
  if (id) {
    const { data, error } = await supabase
      .from("stock_locations")
      .update(values)
      .eq("id", id)
      .select("id");
    if (error) throw friendlyLocationError(error);
    // Row Level Security hides rows the caller may not change, so nothing comes back.
    if (!data || data.length === 0)
      throw new Error("You are not allowed to change stock locations.");
    return;
  }
  const { error } = await supabase.from("stock_locations").insert(values);
  if (error) throw friendlyLocationError(error);
}

export const API_SCOPES = [
  { value: "availability:read", label: "Read availability" },
  { value: "reservations:write", label: "Reserve and release stock" },
  { value: "shipments:write", label: "Record shipments" },
  { value: "returns:write", label: "Announce returns" },
] as const;
export type ApiScope = (typeof API_SCOPES)[number]["value"];

export const apiClientSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  key_prefix: z.string(),
  scopes: z.array(z.string()),
  is_active: z.boolean(),
  last_used_at: z.string().nullable(),
  created_at: z.string(),
  revoked_at: z.string().nullable(),
});
export type ApiClient = z.infer<typeof apiClientSchema>;

export function apiClientsQuery() {
  return queryOptions({
    queryKey: ["admin", "api-clients"],
    queryFn: async (): Promise<ApiClient[]> => {
      // The key fingerprint column is not readable by anyone signed in, so name the columns.
      const { data, error } = await getSupabase()
        .from("api_clients")
        .select("id, name, key_prefix, scopes, is_active, last_used_at, created_at, revoked_at")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return z.array(apiClientSchema).parse(data ?? []);
    },
  });
}

export const apiClientInputSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().min(2, "Enter a name of at least 2 characters.").max(80)),
  scopes: z
    .array(z.enum(API_SCOPES.map((scope) => scope.value) as [ApiScope, ...ApiScope[]]))
    .min(1, "Choose at least one permission."),
});

const issuedKeySchema = z.object({ id: z.string().uuid(), api_key: z.string().min(20) });

/** Returns the key once. It cannot be read back afterwards: only its fingerprint is stored. */
export async function createApiClient(input: { name: string; scopes: string[] }): Promise<string> {
  const values = apiClientInputSchema.parse(input);
  const { data, error } = await getSupabase().rpc("create_api_client", {
    _name: values.name,
    _scopes: values.scopes,
  });
  if (error) throw new Error(error.message);
  return issuedKeySchema.parse(data).api_key;
}

export async function revokeApiClient(id: string): Promise<void> {
  const { error } = await getSupabase().rpc("revoke_api_client", { _client_id: id });
  if (error) throw new Error(error.message);
}
