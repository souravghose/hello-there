import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { ArrowLeft, Check, FilePenLine, Package, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatMoney } from "@/lib/admin/format";
import { productDetailQuery } from "@/lib/admin/products";
import { storeBasicsQuery } from "@/lib/admin/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/products_/$productId")({
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.productId)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(productDetailQuery(params.productId)),
      context.queryClient.ensureQueryData(storeBasicsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Product details — ANDRESSCO Admin" },
      { name: "description", content: "Product pricing, media, variants and inventory details." },
      { property: "og:title", content: "Product details — ANDRESSCO Admin" },
      { property: "og:description", content: "Product media, pricing and stock details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProductDetailsPage,
  errorComponent: ProductDetailsError,
  notFoundComponent: () => (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Product not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/products">Back to products</Link>
      </Button>
    </div>
  ),
});

function ProductDetailsError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The product could not be loaded</h2>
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

function ProductDetailsPage() {
  const { productId } = Route.useParams();
  const { data: product } = useSuspenseQuery(productDetailQuery(productId));
  const { data: store } = useSuspenseQuery(storeBasicsQuery);
  const primaryImage = product.images.find((image) => image.is_primary) ?? product.images[0];
  const gallery = primaryImage
    ? product.images.filter((image) => image.id !== primaryImage.id)
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" className="-ml-2 text-muted-foreground">
          <Link to="/products">
            <ArrowLeft className="size-4" /> Back to products
          </Link>
        </Button>
        <Button asChild>
          <Link to="/products/$productId/edit" params={{ productId }} search={{ duplicate: false }}>
            <FilePenLine className="size-4" /> Edit product
          </Link>
        </Button>
      </div>

      <section className="glass overflow-hidden rounded-3xl">
        <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="bg-muted/35 p-4 sm:p-6">
            {primaryImage ? (
              <img
                src={primaryImage.url}
                alt={primaryImage.alt_text ?? product.name}
                className="aspect-square w-full rounded-2xl border bg-card object-cover"
              />
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border border-dashed text-muted-foreground">
                <Package className="size-10" />
                <p className="mt-3 text-sm">No product image</p>
              </div>
            )}
            {gallery.length > 0 && (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {gallery.map((image) => (
                  <img
                    key={image.id}
                    src={image.url}
                    alt={image.alt_text ?? product.name}
                    className="aspect-square w-full rounded-xl border bg-card object-cover"
                  />
                ))}
              </div>
            )}
          </div>
          <div className="p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  "capitalize",
                  product.status === "published" && "border-success/30 bg-success/10 text-success",
                )}
              >
                {product.status === "published" ? "Active" : product.status}
              </Badge>
              {product.out_of_stock && (
                <Badge variant="outline" className="border-destructive/25 text-destructive">
                  Out of stock
                </Badge>
              )}
              {product.low_stock && (
                <Badge variant="outline" className="border-warning/30 bg-warning/10 text-warning">
                  Low stock
                </Badge>
              )}
            </div>
            <h2 className="mt-4 font-display text-3xl sm:text-4xl">{product.name}</h2>
            <p className="mt-2 break-all text-sm text-muted-foreground">/{product.slug}</p>
            <div className="mt-5 flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-semibold">
                {formatMoney(product.sale_price ?? product.regular_price, product.currency)}
              </span>
              {product.sale_price !== null && (
                <span className="text-sm text-muted-foreground line-through">
                  {formatMoney(product.regular_price, product.currency)}
                </span>
              )}
            </div>
            <p className="mt-5 text-sm leading-6 text-muted-foreground">
              {product.short_description || "No short description."}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Category</dt>
                <dd className="mt-1 font-medium">{product.category_name || "Uncategorized"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Brand</dt>
                <dd className="mt-1 font-medium">{product.brand_name || "No brand"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Product type</dt>
                <dd className="mt-1 font-medium">{product.product_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Inventory</dt>
                <dd className="mt-1 font-medium">{product.inventory_units} tracked units</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="mt-1 text-xs">
                  {formatDateTime(product.created_at, store.timezone)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last updated</dt>
                <dd className="mt-1 text-xs">
                  {formatDateTime(product.updated_at, store.timezone)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Variants</dt>
                <dd className="mt-1 font-medium">{product.variant_count}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="glass rounded-2xl p-5 sm:p-6">
          <h3 className="font-display text-xl">Description</h3>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
            {product.description || "No full description has been added."}
          </p>
          {(product.seo_title || product.seo_description) && (
            <div className="mt-5 border-t pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Search preview
              </p>
              <p className="mt-2 font-medium">{product.seo_title || product.name}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {product.seo_description}
              </p>
            </div>
          )}
        </section>

        <section className="glass rounded-2xl p-5 sm:p-6">
          <h3 className="font-display text-xl">Variants & inventory</h3>
          <ul className="mt-4 space-y-3">
            {product.variants.map((variant) => (
              <li
                key={variant.id}
                className={cn("rounded-xl border p-4", !variant.is_active && "opacity-65")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold">{variant.sku}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[variant.color, variant.size].filter(Boolean).join(" · ") ||
                        "Default variant"}
                      {variant.barcode ? ` · ${variant.barcode}` : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      variant.track_inventory && variant.stock_quantity === 0
                        ? "text-destructive"
                        : variant.track_inventory &&
                            variant.stock_quantity <= variant.low_stock_threshold
                          ? "text-warning"
                          : "text-success",
                    )}
                  >
                    {variant.track_inventory ? `${variant.stock_quantity} units` : "Not tracked"}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                  <span>
                    {variant.price_override === null
                      ? "Uses product price"
                      : `Override ${formatMoney(variant.price_override, product.currency)}`}
                  </span>
                  <span>Alert at {variant.low_stock_threshold}</span>
                  <span className="flex items-center gap-1">
                    {variant.is_active ? <Check className="size-3" /> : <X className="size-3" />}
                    {variant.is_active ? "Available" : "Excluded"}
                  </span>
                  {variant.allow_backorders && <span>Backorders allowed at zero</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
