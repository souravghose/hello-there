import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { ArrowLeft, Printer, ShieldCheck } from "lucide-react";
import { InventoryProduct } from "@/components/admin/inventory-product";
import { OrderBadge, OrderError, OrderMissing, OrdersPending } from "@/components/admin/order-ui";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { orderDetailQuery, shippingLines, saveOrderNotes } from "@/lib/admin/orders";
export const Route = createFileRoute("/_authenticated/orders_/$orderId")({
  beforeLoad: ({ context }) => {
    if (!canAccessSection(context.admin.role, "orders"))
      throw redirect({ to: "/access-denied", search: { reason: "forbidden" } });
  },
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.orderId)) throw notFound();
    await context.queryClient.ensureQueryData(orderDetailQuery(params.orderId));
  },
  head: () => ({
    meta: [
      { title: "Order details — ANDRESSCO" },
      {
        name: "description",
        content: "Historical order items, customer shipping snapshot and order timeline.",
      },
      { property: "og:title", content: "Order details — ANDRESSCO" },
      { property: "og:description", content: "Review historical ANDRESSCO order records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: OrderDetails,
  errorComponent: OrderError,
  notFoundComponent: OrderMissing,
  pendingComponent: OrdersPending,
});
function OrderDetails() {
  const { orderId } = Route.useParams();
  const { data } = useSuspenseQuery(orderDetailQuery(orderId));
  const { order, items, history } = data;
  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <Button variant="ghost" asChild>
        <Link to="/orders">
          <ArrowLeft className="size-4" />
          Back to Orders
        </Link>
      </Button>
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <h2 className="font-display text-3xl">{order.order_number}</h2>
          <p className="my-2 text-sm text-muted-foreground">
            {formatDateTime(order.placed_at, "Asia/Dhaka")}
          </p>
          <div className="flex gap-2">
            <OrderBadge value={order.status} />
            <OrderBadge value={order.payment_status} />
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Button variant="outline" asChild>
            <Link to="/orders/$orderId/print" params={{ orderId }} search={{ kind: "invoice" }}>
              <Printer className="size-4" />
              Print / Save invoice
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/orders/$orderId/print" params={{ orderId }} search={{ kind: "packing" }}>
              Packing slip
            </Link>
          </Button>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <section className="glass rounded-2xl p-5">
            <h3 className="font-display text-xl">Order items</h3>
            <p className="mb-4 mt-1 text-xs text-muted-foreground">
              Purchase-time images and prices; current catalog prices are not used.
            </p>
            <Table aria-label="Order items" className="min-w-[650px]">
              <TableHeader>
                <TableRow>
                  {["Product", "SKU / variant", "Quantity", "Unit price", "Line total"].map((x) => (
                    <TableHead key={x}>{x}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <InventoryProduct
                        name={item.product_name}
                        imageUrl={item.image_url}
                        imageAlt={item.product_name}
                      />
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs">{item.sku ?? "—"}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.variant_label ?? "No variant snapshot"}
                      </p>
                    </TableCell>
                    <TableCell>{item.quantity}</TableCell>
                    <TableCell>{formatMoney(item.unit_price, order.currency)}</TableCell>
                    <TableCell>{formatMoney(item.line_total, order.currency)}</TableCell>
                  </TableRow>
                ))}
                {!items.length && (
                  <TableRow>
                    <TableCell colSpan={5}>No saved order items.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </section>
          <div className="grid gap-5 md:grid-cols-2">
            <section className="glass rounded-2xl p-5">
              <h3 className="font-display text-xl">Customer information</h3>
              <p className="mt-3 font-medium">{order.customer_name ?? "Not recorded"}</p>
              <p className="mt-1 break-all text-sm">
                {order.customer_email ?? "Email not recorded"}
              </p>
              <p className="mt-1 text-sm">{order.customer_phone ?? "Phone not recorded"}</p>
              {data.previousOrders !== null && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {data.previousOrders} earlier orders linked to this customer
                </p>
              )}
            </section>
            <section className="glass rounded-2xl p-5">
              <h3 className="font-display text-xl">Shipping snapshot</h3>
              <div className="mt-3 space-y-1 text-sm">
                {shippingLines(order.shipping_address).length ? (
                  shippingLines(order.shipping_address).map((line, i) => <p key={i}>{line}</p>)
                ) : (
                  <p className="text-muted-foreground">No shipping address recorded.</p>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Saved with this order, not the customer's current address.
              </p>
            </section>
          </div>
          <section className="glass rounded-2xl p-5" aria-label="Order timeline">
            <h3 className="font-display text-xl">Timeline</h3>
            <ol className="mt-4 space-y-4 border-l border-primary/20 pl-5">
              {history.map((event) => (
                <li key={event.id}>
                  <p className="font-medium">
                    {humanize(event.kind)}:{" "}
                    {event.from_value ? `${humanize(event.from_value)} → ` : ""}
                    {humanize(event.to_value)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(event.created_at, "Asia/Dhaka")}
                  </p>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {event.changed_by ? `Actor ID: ${event.changed_by}` : "Actor not recorded"}
                  </p>
                  {event.note && <p className="mt-2 text-sm">{event.note}</p>}
                </li>
              ))}
              {!history.length && (
                <li className="text-sm text-muted-foreground">No saved timeline events.</li>
              )}
            </ol>
          </section>
          <section className="glass rounded-2xl p-5">
            <h3 className="font-display text-xl">Admin notes</h3>
            <OrderNotes key={`${order.id}:${order.notes}`} id={order.id} notes={order.notes} />
            <p className="mt-3 text-xs text-muted-foreground">
              Visible to authorized order staff only. Notes are excluded from invoice and packing
              slip.
            </p>
          </section>
        </div>
        <aside className="min-w-0 space-y-5">
          <section className="glass rounded-2xl p-5">
            <h3 className="font-display text-xl">Financial summary</h3>
            <dl className="mt-4 space-y-3 text-sm">
              {[
                ["Subtotal", order.subtotal],
                ["Discount", -order.discount_total],
                ["Shipping", order.shipping_total],
                ["Grand total", order.total],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2">
                  <dt>{label}</dt>
                  <dd className="font-semibold">{formatMoney(Number(value), order.currency)}</dd>
                </div>
              ))}
            </dl>
            {order.discount_code && <p className="mt-3 text-xs">Coupon: {order.discount_code}</p>}
            <div className="mt-4 border-t pt-4">
              <p className="mb-2 text-sm">
                Method: {order.payment_method ? humanize(order.payment_method) : "Not recorded"}
              </p>
              <OrderBadge value={order.payment_status} />
            </div>
          </section>
          <section className="glass rounded-2xl p-5">
            <ShieldCheck className="mb-3 size-5 text-primary" />
            <h3 className="font-medium">Protected operations</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Status updates, cancellation, returns and payment verification are unavailable until
              the required database safeguards are approved. No stock or payment changes are made by
              this page.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Courier and tracking details are not stored in the current order model.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function OrderNotes({ id, notes }: { id: string; notes: string | null }) {
  const [draft, setDraft] = useState(notes ?? "");
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => saveOrderNotes(id, draft, notes),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["admin", "order", id] });
      await client.invalidateQueries({ queryKey: ["admin", "orders"] });
      toast.success("Admin notes saved.");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
    >
      <Textarea
        aria-label="Private administrator notes"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={10000}
        rows={4}
      />
      <Button type="submit" disabled={mutation.isPending || draft === (notes ?? "")}>
        {mutation.isPending ? "Saving notes…" : "Save admin notes"}
      </Button>
    </form>
  );
}
