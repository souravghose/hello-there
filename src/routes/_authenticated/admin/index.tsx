import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  AlertTriangle,
  Banknote,
  FolderTree,
  Package,
  PackageX,
  ShoppingBag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { canAccessSection, ROLE_LABELS } from "@/lib/admin/access";
import { formatDateTime, formatMoney, humanize } from "@/lib/admin/format";
import { dashboardSummaryQuery, recentOrdersQuery, storeBasicsQuery } from "@/lib/admin/queries";

export const Route = createFileRoute("/_authenticated/admin/")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(dashboardSummaryQuery),
      context.queryClient.ensureQueryData(storeBasicsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Overview — ANDRESSCO Admin" },
      { name: "description", content: "Store overview for the ANDRESSCO administration." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Overview,
  errorComponent: OverviewError,
  notFoundComponent: () => (
    <p className="text-sm text-muted-foreground">This page does not exist.</p>
  ),
});

function OverviewError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The overview could not be loaded</h2>
      <p className="mt-2 break-words text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button
        className="mt-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "warning";
}) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm text-muted-foreground">{label}</p>
        <span
          className={
            tone === "warning"
              ? "flex size-9 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning"
              : "flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          }
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 truncate text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function RecentOrders({ timeZone }: { timeZone: string }) {
  const { data: orders } = useSuspenseQuery(recentOrdersQuery);
  if (orders.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No orders have been placed yet.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {orders.map((order) => (
        <li key={order.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {order.order_number}
              {order.customer_name ? ` · ${order.customer_name}` : ""}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {formatDateTime(order.placed_at, timeZone)} · {humanize(order.status)} ·{" "}
              {humanize(order.payment_status)}
            </p>
          </div>
          <p className="shrink-0 text-sm font-semibold">
            {formatMoney(order.total, order.currency)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Overview() {
  const { admin } = Route.useRouteContext();
  const { data: summary } = useSuspenseQuery(dashboardSummaryQuery);
  const { data: store } = useSuspenseQuery(storeBasicsQuery);
  const seesOrders = canAccessSection(admin.role, "orders");
  const number = (value: number) => value.toLocaleString("en-BD");

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="bg-brand-gradient absolute inset-0 opacity-10" aria-hidden="true" />
        <div className="relative">
          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
            {store.store_name}
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl">
            Welcome back{admin.fullName ? `, ${admin.fullName}` : ""}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed in as {ROLE_LABELS[admin.role]} · {store.currency} · {store.timezone}
          </p>
        </div>
      </section>

      <section aria-label="Store figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {seesOrders && summary.revenue !== undefined && (
          <StatCard
            label="Revenue"
            value={formatMoney(summary.revenue, store.currency)}
            hint="Paid orders, excluding cancelled and refunded"
            icon={Banknote}
          />
        )}
        {seesOrders && summary.orders !== undefined && (
          <StatCard
            label="Orders"
            value={number(summary.orders)}
            hint={`${number(summary.pending_orders ?? 0)} waiting to be confirmed`}
            icon={ShoppingBag}
          />
        )}
        {seesOrders && summary.customers !== undefined && (
          <StatCard label="Customers" value={number(summary.customers)} icon={Users} />
        )}
        <StatCard
          label="Products"
          value={number(summary.products)}
          hint={`${number(summary.published_products)} published`}
          icon={Package}
        />
        <StatCard label="Categories" value={number(summary.categories)} icon={FolderTree} />
        <StatCard
          label="Low stock"
          value={number(summary.low_stock)}
          hint="Items at or below their alert level"
          icon={AlertTriangle}
          tone={summary.low_stock > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Out of stock"
          value={number(summary.out_of_stock)}
          icon={PackageX}
          tone={summary.out_of_stock > 0 ? "warning" : "default"}
        />
      </section>

      {seesOrders && (
        <section className="glass rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-lg">Recent orders</h2>
          <Suspense
            fallback={
              <div className="mt-4 space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            }
          >
            <RecentOrders timeZone={store.timezone} />
          </Suspense>
        </section>
      )}
    </div>
  );
}
