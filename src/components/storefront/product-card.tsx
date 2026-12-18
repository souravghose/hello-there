import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface ProductCardProps {
  name: string;
  /** Already formatted for display, e.g. "৳4,850". */
  price: string;
  /** Formatted original price, shown struck through when the item is reduced. */
  compareAtPrice?: string;
  brand?: string;
  imageUrl: string;
  imageAlt?: string;
  /** Short label over the image, e.g. "New" or "Sold out". */
  label?: string;
  soldOut?: boolean;
  /** Load at once for cards visible when the page opens; the rest load as they near. */
  eager?: boolean;
  /** Wraps the card in the page's own link, e.g. (c) => <Link to="...">{c}</Link>. */
  renderLink?: (children: ReactNode) => ReactNode;
  className?: string;
}

/** Storefront product card. Every image sits in the same 3:4 frame. */
export function ProductCard({
  name,
  price,
  compareAtPrice,
  brand,
  imageUrl,
  imageAlt,
  label,
  soldOut = false,
  eager = false,
  renderLink,
  className,
}: ProductCardProps) {
  const body = (
    <>
      <div className="relative aspect-[3/4] overflow-hidden bg-secondary">
        <img
          src={imageUrl}
          alt={imageAlt ?? name}
          width={900}
          height={1200}
          loading={eager ? undefined : "lazy"}
          className={cn(
            "size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]",
            soldOut && "opacity-70",
          )}
        />
        {label && (
          <span className="absolute left-3 top-3 bg-background px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground">
            {label}
          </span>
        )}
      </div>
      <div className="pt-4">
        {brand && <p className="eyebrow">{brand}</p>}
        <h3 className="mt-1.5 text-sm font-medium leading-snug text-foreground">
          <span className="link-underline pb-0.5">{name}</span>
        </h3>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className={cn(compareAtPrice ? "text-brand-wine" : "text-foreground")}>
            {price}
          </span>
          {compareAtPrice && (
            <span className="text-muted-foreground line-through">{compareAtPrice}</span>
          )}
        </p>
      </div>
    </>
  );
  return (
    <article className={cn("group min-w-0", className)}>
      {renderLink ? renderLink(body) : body}
    </article>
  );
}
