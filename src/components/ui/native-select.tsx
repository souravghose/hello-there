import * as React from "react";
import { ChevronDown } from "lucide-react";

import { fieldStyles } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";

/**
 * The browser's own select, styled like every other field. Use it for short option
 * lists in filters and forms; use Select for rich or searchable choices.
 */
const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select"> & { wrapperClassName?: string }
>(({ className, wrapperClassName, children, ...props }, ref) => (
  <div className={cn("relative", wrapperClassName)}>
    <select
      ref={ref}
      className={cn(fieldStyles, "h-9 cursor-pointer appearance-none py-1 pr-9", className)}
      {...props}
    >
      {children}
    </select>
    <ChevronDown
      className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
  </div>
));
NativeSelect.displayName = "NativeSelect";

export { NativeSelect };
