import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface CategoryCardProps {
  name: string;
  /** e.g. "24 pieces". */
  caption?: string;
  imageUrl: string;
  imageAlt?: string;
  eager?: boolean;
  renderLink?: (children: ReactNode) => ReactNode;
  className?: string;
}

/** Storefront category card. Every image sits in the same 4:5 frame. */
export function CategoryCard({
  name,
  caption,
  imageUrl,
  imageAlt,
  eager = false,
  renderLink,
  className,
}: CategoryCardProps) {
  const body = (
    <>
      <div className="aspect-[4/5] overflow-hidden bg-secondary">
        <img
          src={imageUrl}
          alt={imageAlt ?? name}
          width={1152}
          height={1440}
          loading={eager ? undefined : "lazy"}
          className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex items-end justify-between gap-4 border-b border-foreground/15 pb-4 pt-5 transition-colors duration-300 group-hover:border-foreground">
        <div className="min-w-0">
          <h3 className="font-display text-2xl leading-tight text-foreground">{name}</h3>
          {caption && <p className="mt-1 text-xs text-muted-foreground">{caption}</p>}
        </div>
        <ArrowRight
          className="size-4 shrink-0 text-foreground transition-transform duration-300 group-hover:translate-x-1"
          aria-hidden="true"
        />
      </div>
    </>
  );
  return (
    <article className={cn("group min-w-0", className)}>
      {renderLink ? renderLink(body) : body}
    </article>
  );
}
