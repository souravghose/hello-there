import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { OrderDocument } from "@/components/admin/order-document";
import { OrderError, OrderMissing, OrdersPending } from "@/components/admin/order-ui";
import { canAccessSection } from "@/lib/admin/access";
import { orderDetailQuery, orderStoreQuery } from "@/lib/admin/orders";
export const Route = createFileRoute("/_authenticated/orders_/$orderId_/print")({
  validateSearch: z.object({ kind: z.string().default("invoice").catch("invoice") }),
  beforeLoad: ({ context }) => {
    if (!canAccessSection(context.admin.role, "orders"))
      throw redirect({ to: "/access-denied", search: { reason: "forbidden" } });
  },
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.orderId)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(orderDetailQuery(params.orderId)),
      context.queryClient.ensureQueryData(orderStoreQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Print order — ANDRESSCO" },
      {
        name: "description",
        content: "Print an invoice or packing slip from saved order records.",
      },
      { property: "og:title", content: "Print order — ANDRESSCO" },
      { property: "og:description", content: "Historical order invoice and packing slip." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PrintOrder,
  errorComponent: OrderError,
  notFoundComponent: OrderMissing,
  pendingComponent: OrdersPending,
});
function PrintOrder() {
  const { orderId } = Route.useParams();
  const packing = Route.useSearch().kind === "packing";
  const {
    data: { order, items },
  } = useSuspenseQuery(orderDetailQuery(orderId));
  const { data: store } = useSuspenseQuery(orderStoreQuery);
  return (
    <div className="order-print-root mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button asChild variant="outline">
          <Link to="/orders/$orderId" params={{ orderId }}>
            Back to order
          </Link>
        </Button>
        <Button onClick={() => window.print()}>Print {packing ? "packing slip" : "invoice"}</Button>
        <p className="w-full text-xs text-muted-foreground">
          Choose Save as PDF in your browser's print dialog to download this document.
        </p>
      </div>
      <OrderDocument order={order} items={items} store={store} packing={packing} />
    </div>
  );
}
