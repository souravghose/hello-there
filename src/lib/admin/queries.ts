import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { getSupabase } from "@/integrations/external-supabase/client";

const count = z.number().int().nonnegative();

// Order figures are absent for roles that may not see orders.
const summarySchema = z.object({
  products: count,
  published_products: count,
  categories: count,
  low_stock: count,
  out_of_stock: count,
  orders: count.optional(),
  pending_orders: count.optional(),
  revenue: z.coerce.number().nonnegative().optional(),
  customers: count.optional(),
});
export type DashboardSummary = z.infer<typeof summarySchema>;

export const dashboardSummaryQuery = queryOptions({
  queryKey: ["admin", "dashboard-summary"],
  queryFn: async (): Promise<DashboardSummary> => {
    const { data, error } = await getSupabase().rpc("dashboard_summary");
    if (error) throw new Error(error.message);
    return summarySchema.parse(data);
  },
});

const settingsSchema = z.object({
  store_name: z.string(),
  currency: z.string(),
  timezone: z.string(),
});
export type StoreBasics = z.infer<typeof settingsSchema>;

export const storeBasicsQuery = queryOptions({
  queryKey: ["admin", "store-basics"],
  queryFn: async (): Promise<StoreBasics> => {
    const { data, error } = await getSupabase()
      .from("store_settings")
      .select("store_name, currency, timezone")
      .single();
    if (error) throw new Error(error.message);
    return settingsSchema.parse(data);
  },
});

const recentOrderSchema = z.object({
  id: z.string(),
  order_number: z.string(),
  customer_name: z.string().nullable(),
  status: z.string(),
  payment_status: z.string(),
  total: z.coerce.number(),
  currency: z.string(),
  placed_at: z.string(),
});
export type RecentOrder = z.infer<typeof recentOrderSchema>;

export const recentOrdersQuery = queryOptions({
  queryKey: ["admin", "recent-orders"],
  queryFn: async (): Promise<RecentOrder[]> => {
    const { data, error } = await getSupabase()
      .from("orders")
      .select("id, order_number, customer_name, status, payment_status, total, currency, placed_at")
      .order("placed_at", { ascending: false })
      .limit(8);
    if (error) throw new Error(error.message);
    return z.array(recentOrderSchema).parse(data);
  },
});
