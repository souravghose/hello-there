import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";
import { getSupabase } from "@/integrations/external-supabase/client";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;
export const PAYMENT_STATUSES = [
  "unpaid",
  "paid",
  "partially_refunded",
  "refunded",
  "failed",
] as const;
export const ordersSearchSchema = z.object({
  q: z.string().default("").catch(""),
  status: z.string().default("").catch(""),
  payment: z.string().default("").catch(""),
  method: z.string().default("").catch(""),
  from: z.string().default("").catch(""),
  until: z.string().default("").catch(""),
  sort: z.string().default("newest").catch("newest"),
  page: z.number().int().default(1).catch(1),
  size: z.number().int().default(25).catch(25),
});
export type OrdersSearch = z.infer<typeof ordersSearchSchema>;
export function normalizeOrdersSearch(input: OrdersSearch): OrdersSearch {
  return {
    ...input,
    page: Math.max(1, input.page),
    size: [10, 25, 50].includes(input.size) ? input.size : 25,
    status: ORDER_STATUSES.includes(input.status as (typeof ORDER_STATUSES)[number])
      ? input.status
      : "",
    payment: PAYMENT_STATUSES.includes(input.payment as (typeof PAYMENT_STATUSES)[number])
      ? input.payment
      : "",
    sort: ["newest", "oldest", "total_high", "total_low"].includes(input.sort)
      ? input.sort
      : "newest",
  };
}
const nullable = z.string().nullable();
export const orderSchema = z.object({
  id: z.string().uuid(),
  order_number: z.string(),
  customer_id: nullable,
  status: z.string(),
  payment_status: z.string(),
  payment_method: nullable,
  currency: z.string(),
  subtotal: z.coerce.number(),
  discount_total: z.coerce.number(),
  shipping_total: z.coerce.number(),
  total: z.coerce.number(),
  discount_code: nullable,
  customer_name: nullable,
  customer_email: nullable,
  customer_phone: nullable,
  shipping_address: z.unknown(),
  notes: nullable,
  placed_at: z.string(),
});
export type Order = z.infer<typeof orderSchema>;
export const orderItemSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  product_name: z.string(),
  variant_label: nullable,
  sku: nullable,
  image_url: nullable,
  quantity: z.number(),
  unit_price: z.coerce.number(),
  line_total: z.coerce.number(),
});
export type OrderItem = z.infer<typeof orderItemSchema>;
const columns =
  "id, order_number, customer_id, status, payment_status, payment_method, currency, subtotal, discount_total, shipping_total, total, discount_code, customer_name, customer_email, customer_phone, shipping_address, notes, placed_at";
function filteredOrders(filters: OrdersSearch, head = false) {
  let query = getSupabase().from("orders").select(columns, { count: "exact", head });
  const q = filters.q
    .replace(/[%,().\\]/g, " ")
    .trim()
    .slice(0, 120);
  if (q)
    query = query.or(
      `order_number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,customer_email.ilike.%${q}%`,
    );
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.payment) query = query.eq("payment_status", filters.payment);
  if (filters.method) query = query.eq("payment_method", filters.method);
  if (/^\d{4}-\d{2}-\d{2}$/.test(filters.from))
    query = query.gte("placed_at", `${filters.from}T00:00:00+06:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(filters.until))
    query = query.lte("placed_at", `${filters.until}T23:59:59.999+06:00`);
  return query;
}
export function ordersListQuery(input: OrdersSearch) {
  const f = normalizeOrdersSearch(input);
  return queryOptions({
    queryKey: ["admin", "orders", f],
    queryFn: async () => {
      const sortTotal = f.sort.startsWith("total");
      const { data, error, count } = await filteredOrders(f)
        .order(sortTotal ? "total" : "placed_at", {
          ascending: f.sort === "oldest" || f.sort === "total_low",
        })
        .order("id")
        .range((f.page - 1) * f.size, f.page * f.size - 1);
      if (error) throw new Error(error.message);
      const orders = z.array(orderSchema).parse(data ?? []);
      let items: OrderItem[] = [];
      if (orders.length) {
        // Per-order reads avoid the API's 1,000-row cap silently truncating item totals on a page.
        const results = await Promise.all(
          orders.map(async (order) => {
            const result = await getSupabase()
              .from("order_items")
              .select(
                "id, order_id, product_name, variant_label, sku, image_url, quantity, unit_price, line_total",
              )
              .eq("order_id", order.id)
              .order("id")
              .limit(1000);
            if (result.error) throw new Error(result.error.message);
            if (result.data?.length === 1000)
              throw new Error("An order has too many items to display safely.");
            return z.array(orderItemSchema).parse(result.data ?? []);
          }),
        );
        items = results.flat();
      }
      return { orders, items, total: count ?? 0 };
    },
  });
}
export function todayDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function ordersSummaryQuery(input: OrdersSearch) {
  const f = normalizeOrdersSearch({ ...input, status: "", page: 1 });
  return queryOptions({
    queryKey: ["admin", "orders-summary", f, todayDhaka()],
    queryFn: async () => {
      const statuses = ["", "pending", "shipped", "delivered"];
      const counts = await Promise.all(
        statuses.map(async (status) => {
          const { count, error } = await filteredOrders({ ...f, status }, true);
          if (error) throw new Error(error.message);
          return count ?? 0;
        }),
      );
      const day = todayDhaka();
      const { data, error, count } = await getSupabase()
        .from("orders")
        .select("total, currency", { count: "exact" })
        .eq("payment_status", "paid")
        .not("status", "in", "(cancelled,refunded)")
        .gte("placed_at", `${day}T00:00:00+06:00`)
        .lte("placed_at", `${day}T23:59:59.999+06:00`)
        .limit(1000);
      if (error) throw new Error(error.message);
      const revenue = new Map<string, number>();
      if ((count ?? 0) <= 1000)
        for (const row of z
          .array(z.object({ total: z.coerce.number(), currency: z.string() }))
          .parse(data ?? []))
          revenue.set(row.currency, (revenue.get(row.currency) ?? 0) + row.total);
      return {
        total: counts[0] ?? 0,
        pending: counts[1] ?? 0,
        shipped: counts[2] ?? 0,
        delivered: counts[3] ?? 0,
        revenue: [...revenue],
        revenueLimited: (count ?? 0) > 1000,
      };
    },
  });
}
export function orderDetailQuery(id: string) {
  return queryOptions({
    queryKey: ["admin", "order", id],
    queryFn: async () => {
      const client = getSupabase();
      const [order, items, history] = await Promise.all([
        client.from("orders").select(columns).eq("id", id).maybeSingle(),
        client
          .from("order_items")
          .select(
            "id, order_id, product_name, variant_label, sku, image_url, quantity, unit_price, line_total",
          )
          .eq("order_id", id)
          .order("created_at")
          .limit(1000),
        client
          .from("order_status_history")
          .select("id, kind, from_value, to_value, note, changed_by, created_at")
          .eq("order_id", id)
          .order("created_at")
          .order("id")
          .limit(1000),
      ]);
      for (const result of [order, items, history])
        if (result.error) throw new Error(result.error.message);
      if (!order.data) throw notFound();
      if (items.data?.length === 1000 || history.data?.length === 1000)
        throw new Error("This order exceeds the detail display limit.");
      const record = orderSchema.parse(order.data);
      let previousOrders: number | null = null;
      if (record.customer_id) {
        const result = await client
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", record.customer_id)
          .neq("id", id)
          .lt("placed_at", record.placed_at);
        if (result.error) throw new Error(result.error.message);
        previousOrders = result.count ?? 0;
      }
      return {
        order: record,
        items: z.array(orderItemSchema).parse(items.data ?? []),
        history: z
          .array(
            z.object({
              id: z.number(),
              kind: z.string(),
              from_value: nullable,
              to_value: z.string(),
              note: nullable,
              changed_by: nullable,
              created_at: z.string(),
            }),
          )
          .parse(history.data ?? []),
        previousOrders,
      };
    },
  });
}
export const orderStoreQuery = queryOptions({
  queryKey: ["admin", "order-store"],
  queryFn: async () => {
    const { data, error } = await getSupabase()
      .from("store_settings")
      .select("store_name, contact_email, contact_phone, contact_address, timezone")
      .single();
    if (error) throw new Error(error.message);
    return z
      .object({
        store_name: z.string(),
        contact_email: nullable,
        contact_phone: nullable,
        contact_address: nullable,
        timezone: z.string(),
      })
      .parse(data);
  },
});
export function orderCsv(orders: Order[]): string {
  const cell = (value: unknown) =>
    `"${String(value ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""')}"`;
  return (
    "\uFEFF" +
    [
      [
        "Order number",
        "Date",
        "Customer",
        "Email",
        "Phone",
        "Currency",
        "Total",
        "Payment status",
        "Order status",
      ],
      ...orders.map((o) => [
        o.order_number,
        o.placed_at,
        o.customer_name,
        o.customer_email,
        o.customer_phone,
        o.currency,
        o.total,
        o.payment_status,
        o.status,
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
export function downloadOrders(orders: Order[]) {
  const url = URL.createObjectURL(new Blob([orderCsv(orders)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "andressco-orders.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
/** Only the private notes column changes; RLS and the existing audit trigger enforce access and history. */
export async function saveOrderNotes(id: string, notes: string, previousNotes: string | null) {
  z.string().uuid().parse(id);
  const value = z.string().max(10000, "Keep notes to 10,000 characters or fewer.").parse(notes);
  let query = getSupabase()
    .from("orders")
    .update({ notes: value.trim() || null })
    .eq("id", id);
  query = previousNotes === null ? query.is("notes", null) : query.eq("notes", previousNotes);
  const { data, error } = await query.select("id");
  if (error) throw new Error(error.message);
  if (!data?.length)
    throw new Error(
      "Notes changed elsewhere or your access changed. Refresh the order before trying again.",
    );
}
export function shippingLines(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const record = value as Record<string, unknown>;
  return [
    "recipient_name",
    "full_name",
    "name",
    "phone",
    "address_line1",
    "address_line2",
    "address",
    "city",
    "district",
    "postal_code",
    "country",
    "delivery_instructions",
  ].flatMap((key) =>
    typeof record[key] === "string" && record[key] ? [record[key] as string] : [],
  );
}
