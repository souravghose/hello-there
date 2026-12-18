import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { StatusBadge, toneForStatus } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { humanize } from "@/lib/admin/format";
export function OrderBadge({ value }: { value: string }) {
  return <StatusBadge label={humanize(value)} tone={toneForStatus(value)} dot={false} />;
}
export function OrderError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="panel mx-auto max-w-lg rounded-lg p-6">
      <h2 className="font-heading text-xl">Orders could not be loaded</h2>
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
    <div role="status" className="panel animate-pulse rounded-lg p-8">
      Loading order records…
    </div>
  );
}
export function OrderMissing() {
  return (
    <p className="text-muted-foreground">This order could not be found or is not accessible.</p>
  );
}
