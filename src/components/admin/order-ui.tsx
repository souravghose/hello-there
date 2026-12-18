import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { humanize } from "@/lib/admin/format";
export function OrderBadge({ value }: { value: string }) {
  const color =
    value === "paid" || value === "delivered"
      ? "border-success/30 bg-success/10 text-success"
      : value === "cancelled" || value === "failed"
        ? "border-destructive/30 bg-destructive/10 text-destructive"
        : value === "pending" || value === "unpaid"
          ? "border-warning/30 bg-warning/10 text-warning"
          : value === "confirmed"
            ? "border-order-confirmed/30 bg-order-confirmed/10 text-order-confirmed"
            : value === "processing"
              ? "border-order-processing/30 bg-order-processing/10 text-order-processing"
              : value === "shipped"
                ? "border-order-shipped/30 bg-order-shipped/10 text-order-shipped"
                : "border-border bg-muted text-muted-foreground";
  return (
    <Badge variant="outline" className={`whitespace-nowrap ${color}`}>
      {humanize(value)}
    </Badge>
  );
}
export function OrderError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6">
      <h2 className="font-display text-xl">Orders could not be loaded</h2>
      <p className="my-3 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button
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
export function OrdersPending() {
  return (
    <div role="status" className="glass animate-pulse rounded-2xl p-8">
      Loading order records…
    </div>
  );
}
export function OrderMissing() {
  return (
    <p className="text-muted-foreground">This order could not be found or is not accessible.</p>
  );
}
