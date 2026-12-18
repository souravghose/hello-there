import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type StatusTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral"
  | "brand"
  | "confirmed"
  | "processing"
  | "shipped";

const TONE_CLASSES: Record<StatusTone, string> = {
  success: "border-success/25 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-destructive/25 bg-destructive/10 text-destructive",
  info: "border-info/25 bg-info/10 text-info",
  neutral: "border-border bg-muted text-muted-foreground",
  brand: "border-brand-wine/25 bg-accent text-accent-foreground",
  confirmed: "border-order-confirmed/25 bg-order-confirmed/10 text-order-confirmed",
  processing: "border-order-processing/25 bg-order-processing/10 text-order-processing",
  shipped: "border-order-shipped/25 bg-order-shipped/10 text-order-shipped",
};

const STATUS_TONES: Record<string, StatusTone> = {
  active: "success",
  published: "success",
  paid: "success",
  delivered: "success",
  in_stock: "success",
  completed: "success",
  pending: "warning",
  unpaid: "warning",
  draft: "warning",
  low_stock: "warning",
  scheduled: "info",
  refunded: "info",
  confirmed: "confirmed",
  processing: "processing",
  shipped: "shipped",
  cancelled: "danger",
  failed: "danger",
  out_of_stock: "danger",
  archived: "neutral",
  inactive: "neutral",
  hidden: "neutral",
};

/** The colour family for a stored status value; unknown values read as neutral. */
export function toneForStatus(value: string): StatusTone {
  return (
    STATUS_TONES[
      value
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")
    ] ?? "neutral"
  );
}

/** One status indicator for every list and detail page. Colour never carries the meaning alone. */
export function StatusBadge({
  label,
  tone = "neutral",
  dot = true,
  className,
}: {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn(TONE_CLASSES[tone], className)}>
      {dot && <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />}
      {label}
    </Badge>
  );
}
