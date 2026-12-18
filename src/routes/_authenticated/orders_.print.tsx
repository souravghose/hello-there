import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { OrderDocument } from "@/components/admin/order-document";
import { OrderError, OrderMissing, OrdersPending } from "@/components/admin/order-ui";
import { canAccessSection } from "@/lib/admin/access";
import { orderDetailQuery, orderStoreQuery } from "@/lib/admin/orders";
function selectedIds(ids: string) {
  const values = [...new Set(ids.split(",").filter(Boolean))];
  if (
    values.length < 1 ||
    values.length > 50 ||
    values.some((id) => !z.string().uuid().safeParse(id).success)
  )
    throw new Error("Select between 1 and 50 valid orders to print.");
  return values;
}
export const Route = createFileRoute("/_authenticated/orders_/print")({
  validateSearch: z.object({
    ids: z.string().default("").catch(""),
    kind: z.string().default("invoice").catch("invoice"),
  }),
  loaderDeps: ({ search }) => ({ ids: search.ids }),
  beforeLoad: ({ context }) => {
    if (!canAccessSection(context.admin.role, "orders"))
      throw redirect({ to: "/access-denied", search: { reason: "forbidden" } });
  },
  loader: async ({ context, deps }) => {
    const ids = selectedIds(deps.ids);
    for (const id of ids) await context.queryClient.ensureQueryData(orderDetailQuery(id));
    await context.queryClient.ensureQueryData(orderStoreQuery);
  },
  head: () => ({
    meta: [
      { title: "Print selected orders — ANDRESSCO" },
      {
        name: "description",
        content: "Print selected historical order invoices or packing slips.",
      },
      { property: "og:title", content: "Print selected orders — ANDRESSCO" },
      { property: "og:description", content: "Secure batch order documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PrintSelected,
  errorComponent: OrderError,
  notFoundComponent: OrderMissing,
  pendingComponent: OrdersPending,
});
function PrintSelected() {
  const search = Route.useSearch();
  const ids = selectedIds(search.ids);
  const { data: store } = useSuspenseQuery(orderStoreQuery);
  return (
    <div className="order-print-root mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap gap-3 print:hidden">
        <Button asChild variant="outline">
          <Link to="/orders">Back to Orders</Link>
        </Button>
        <Button onClick={() => window.print()}>
          Print selected {search.kind === "packing" ? "packing slips" : "invoices"}
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          Choose Save as PDF in the print dialog to download these documents.
        </p>
      </div>
      {ids.map((id) => (
        <SelectedDocument key={id} id={id} packing={search.kind === "packing"} store={store} />
      ))}
    </div>
  );
}
function SelectedDocument({
  id,
  packing,
  store,
}: {
  id: string;
  packing: boolean;
  store: ComponentProps<typeof OrderDocument>["store"];
}) {
  const { data } = useSuspenseQuery(orderDetailQuery(id));
  return <OrderDocument order={data.order} items={data.items} store={store} packing={packing} />;
}
