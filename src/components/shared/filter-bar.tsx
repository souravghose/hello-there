import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Container for a list's search and filter controls. */
export function FilterBar({
  label,
  children,
  actions,
  className,
}: {
  /** Accessible name, e.g. "Product filters". */
  label: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={label} className={cn("panel p-3 sm:p-4", className)}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
      {actions && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {actions}
        </div>
      )}
    </section>
  );
}

/** A labelled control inside a FilterBar or a form. */
export function FilterField({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
