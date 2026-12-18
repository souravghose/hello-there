import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { CheckCheck, Clock, Download, RefreshCw, ShoppingBag, Truck, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { InventoryProduct } from "@/components/admin/inventory-product";
import { OrderBadge, OrderError, OrderMissing, OrdersPending } from "@/components/admin/order-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canAccessSection } from "@/lib/admin/access";
import { formatDateTime, formatMoney, humanize } from "@/lib/admin/format";
import {
  downloadOrders,
  normalizeOrdersSearch,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ordersListQuery,
  ordersSearchSchema,
  ordersSummaryQuery,
  type OrdersSearch,
} from "@/lib/admin/orders";
export const Route = createFileRoute("/_authenticated/orders")({
  validateSearch: ordersSearchSchema,
  loaderDeps: ({ search }) => normalizeOrdersSearch(search),
  beforeLoad: ({ context }) => {
    if (!canAccessSection(context.admin.role, "orders"))
      throw redirect({ to: "/access-denied", search: { reason: "forbidden" } });
  },
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(ordersListQuery(deps)),
      context.queryClient.ensureQueryData(ordersSummaryQuery(deps)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Orders Management — ANDRESSCO" },
      { name: "description", content: "Track, review and print real ANDRESSCO orders." },
      { property: "og:title", content: "Orders Management — ANDRESSCO" },
      {
        property: "og:description",
        content: "Secure order records, customer snapshots and historical totals.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: OrdersPage,
  errorComponent: OrderError,
  notFoundComponent: OrderMissing,
  pendingComponent: OrdersPending,
});
function OrdersPage() {
  const filters = normalizeOrdersSearch(Route.useSearch());
  const navigate = Route.useNavigate();
  const client = useQueryClient();
  const { data } = useSuspenseQuery(ordersListQuery(filters));
  const { data: summary } = useSuspenseQuery(ordersSummaryQuery(filters));
  const [draft, setDraft] = useState(filters.q);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  function update(values: Partial<OrdersSearch>) {
    setSelected([]);
    void navigate({ search: { ...filters, ...values, page: values.page ?? 1 } });
  }
  const stats = [
    { label: "Total Orders", value: summary.total, icon: ShoppingBag, status: "" },
    { label: "Pending Orders", value: summary.pending, icon: Clock, status: "pending" },
    { label: "Shipped Orders", value: summary.shipped, icon: Truck, status: "shipped" },
    { label: "Delivered Orders", value: summary.delivered, icon: CheckCheck, status: "delivered" },
  ];
  async function exportFiltered() {
    setBusy(true);
    try {
      const first = await client.fetchQuery(ordersListQuery({ ...filters, page: 1, size: 50 }));
      if (first.total > 5000)
        throw new Error("Narrow the filters to 5,000 orders or fewer before exporting.");
      const records = [...first.orders];
      for (let page = 2; page <= Math.ceil(first.total / 50); page++) {
        records.push(
          ...(await client.fetchQuery(ordersListQuery({ ...filters, page, size: 50 }))).orders,
        );
      }
      downloadOrders(records);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }
  function search(event: FormEvent) {
    event.preventDefault();
    update({ q: draft });
  }
  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Commerce operations
          </p>
          <h2 className="mt-1 font-display text-3xl">Orders Management</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Track, process and manage your store orders.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => void exportFiltered()}>
            <Download className="size-4" />
            {busy ? "Exporting…" : "Export filtered orders"}
          </Button>
          <Button
            variant="outline"
            aria-label="Refresh orders"
            onClick={() => void client.invalidateQueries({ queryKey: ["admin"] })}
          >
            <RefreshCw className="size-4" />
          </Button>
        </div>
      </div>
      <section aria-label="Order statistics" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {stats.map((stat) => (
          <button
            key={stat.label}
            className="glass rounded-2xl p-4 text-left transition-colors hover:bg-secondary/50"
            onClick={() => update({ status: stat.status })}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{stat.label}</span>
              <stat.icon className="size-5 text-primary" />
            </div>
            <p className="mt-3 text-2xl font-semibold">{stat.value.toLocaleString()}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Matching search, payment and dates
            </p>
          </button>
        ))}
        <button
          className="glass col-span-2 rounded-2xl p-4 text-left xl:col-span-1"
          onClick={() =>
            update({
              from: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date()),
              until: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
                new Date(),
              ),
              payment: "paid",
              status: "",
            })
          }
        >
          <div className="flex justify-between">
            <span className="text-xs text-muted-foreground">Today's Revenue</span>
            <Wallet className="size-5 text-primary" />
          </div>
          <p className="mt-3 text-xl font-semibold">
            {summary.revenueLimited
              ? "Unavailable"
              : summary.revenue.length
                ? summary.revenue
                    .map(([currency, total]) => formatMoney(total, currency))
                    .join(" · ")
                : formatMoney(0, "BDT")}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Paid orders placed today, excluding cancelled/refunded · Dhaka
          </p>
        </button>
      </section>
      <section className="glass min-w-0 rounded-2xl p-4 sm:p-5" aria-label="Orders listing">
        <form onSubmit={search} className="mb-4 flex flex-wrap gap-2">
          <Input
            aria-label="Search orders"
            className="min-w-0 flex-1 basis-56"
            placeholder="Order number, customer, phone or email"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit">Search</Button>
        </form>
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <div>
            <Label htmlFor="order-status">Order status</Label>
            <select
              id="order-status"
              className="mt-1 h-10 w-full rounded-md border bg-background px-2 text-sm"
              value={filters.status}
              onChange={(e) => update({ status: e.target.value })}
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="payment-status">Payment status</Label>
            <select
              id="payment-status"
              className="mt-1 h-10 w-full rounded-md border bg-background px-2 text-sm"
              value={filters.payment}
              onChange={(e) => update({ payment: e.target.value })}
            >
              <option value="">All payments</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="payment-method">Payment method</Label>
            <Input
              id="payment-method"
              className="mt-1"
              placeholder="Exact method or blank"
              value={filters.method}
              onChange={(e) => update({ method: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="from-date">From (Dhaka)</Label>
            <Input
              id="from-date"
              className="mt-1"
              type="date"
              value={filters.from}
              onChange={(e) => update({ from: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="until-date">Until (Dhaka)</Label>
            <Input
              id="until-date"
              className="mt-1"
              type="date"
              value={filters.until}
              onChange={(e) => update({ until: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="order-sort">Sort</Label>
            <select
              id="order-sort"
              className="mt-1 h-10 w-full rounded-md border bg-background px-2 text-sm"
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="total_high">Highest total</option>
              <option value="total_low">Lowest total</option>
            </select>
          </div>
        </div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">
            {selected.length} selected on this page
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!selected.length}
              onClick={() => downloadOrders(data.orders.filter((o) => selected.includes(o.id)))}
            >
              Export selected orders
            </Button>
            {selected.length > 0 && (
              <>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/orders/print" search={{ ids: selected.join(","), kind: "invoice" }}>
                    Print selected invoices
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/orders/print" search={{ ids: selected.join(","), kind: "packing" }}>
                    Print selected packing slips
                  </Link>
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft("");
                update(ordersSearchSchema.parse({}));
              }}
            >
              Clear filters
            </Button>
          </div>
        </div>
        <Table aria-label="Orders table" className="min-w-[1150px]">
          <TableHeader>
            <TableRow>
              <TableHead>
                <Checkbox
                  aria-label="Select current page"
                  checked={
                    data.orders.length > 0 && data.orders.every((o) => selected.includes(o.id))
                  }
                  onCheckedChange={(v) => setSelected(v ? data.orders.map((o) => o.id) : [])}
                />
              </TableHead>
              {[
                "Product / order",
                "Order number",
                "Date",
                "Customer",
                "Phone",
                "Items",
                "Total",
                "Payment",
                "Status",
                "Actions",
              ].map((label) => (
                <TableHead key={label}>{label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.orders.map((order) => {
              const items = data.items.filter((i) => i.order_id === order.id);
              const item = items[0];
              return (
                <TableRow key={order.id}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Select ${order.order_number}`}
                      checked={selected.includes(order.id)}
                      onCheckedChange={(v) =>
                        setSelected((prev) =>
                          v ? [...prev, order.id] : prev.filter((id) => id !== order.id),
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <InventoryProduct
                      name={item?.product_name ?? order.order_number}
                      imageUrl={item?.image_url ?? null}
                      imageAlt={item?.product_name ?? null}
                    />
                  </TableCell>
                  <TableCell className="font-medium">
                    <Link
                      to="/orders/$orderId"
                      params={{ orderId: order.id }}
                      className="text-primary hover:underline"
                    >
                      {order.order_number}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatDateTime(order.placed_at, "Asia/Dhaka")}
                  </TableCell>
                  <TableCell>{order.customer_name ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{order.customer_phone ?? "—"}</TableCell>
                  <TableCell>{items.reduce((sum, i) => sum + i.quantity, 0)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatMoney(order.total, order.currency)}
                  </TableCell>
                  <TableCell>
                    <OrderBadge value={order.payment_status} />
                  </TableCell>
                  <TableCell>
                    <OrderBadge value={order.status} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        to="/orders/$orderId"
                        params={{ orderId: order.id }}
                        aria-label={`View ${order.order_number}`}
                      >
                        View
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {!data.orders.length && (
              <TableRow>
                <TableCell colSpan={11} className="h-32 text-center">
                  <p className="font-medium">No orders found</p>
                  <p className="mt-1 text-muted-foreground">
                    Orders matching your filters will appear here.
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {data.total} orders · Page {filters.page} of{" "}
            {Math.max(1, Math.ceil(data.total / filters.size))}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Orders per page"
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={filters.size}
              onChange={(e) => update({ size: Number(e.target.value) })}
            >
              {[10, 25, 50].map((s) => (
                <option key={s} value={s}>
                  {s} per page
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page === 1}
              onClick={() => update({ page: filters.page - 1 })}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={filters.page * filters.size >= data.total}
              onClick={() => update({ page: filters.page + 1 })}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">
        Order lifecycle changes, payment verification, courier booking and returns await approved
        database safeguards. Existing historical records remain unchanged.
      </p>
    </div>
  );
}
