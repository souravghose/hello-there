import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { ArrowLeft, Award, ExternalLink, Mail, Package, Pencil, Phone, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { brandListQuery, brandProductsQuery } from "@/lib/admin/brands";
import { formatMoney } from "@/lib/admin/format";

export const Route = createFileRoute("/_authenticated/brands_/$brandId")({
  loader: async ({ context, params }) => {
    const brands = await context.queryClient.fetchQuery(brandListQuery());
    if (!brands.some((brand) => brand.id === params.brandId)) throw notFound();
    await context.queryClient.ensureQueryData(brandProductsQuery(params.brandId));
  },
  head: () => ({
    meta: [
      { title: "Brand details — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Inspect an ANDRESSCO brand, its identity and assigned products.",
      },
      { property: "og:title", content: "Brand details — ANDRESSCO Admin" },
      { property: "og:description", content: "Brand identity and live product assignments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: BrandDetailsPage,
  errorComponent: BrandDetailsError,
  notFoundComponent: () => (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Brand not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/brands">Back to brands</Link>
      </Button>
    </div>
  ),
});

function BrandDetailsError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The brand could not be loaded</h2>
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

function BrandDetailsPage() {
  const { brandId } = Route.useParams();
  const { data: brands } = useSuspenseQuery(brandListQuery());
  const { data: products } = useSuspenseQuery(brandProductsQuery(brandId));
  const brand = brands.find((item) => item.id === brandId);
  if (!brand) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" className="-ml-3 text-muted-foreground">
          <Link to="/brands">
            <ArrowLeft /> All brands
          </Link>
        </Button>
        <Button asChild>
          <Link to="/brands/$brandId/edit" params={{ brandId }}>
            <Pencil /> Edit brand
          </Link>
        </Button>
      </div>

      <section className="glass overflow-hidden rounded-3xl">
        <div className="grid md:grid-cols-[260px_minmax(0,1fr)]">
          <div className="grid place-items-center bg-muted/30 p-8">
            {brand.logo_url ? (
              <img
                src={brand.logo_url}
                alt={`${brand.name} logo`}
                width={320}
                height={240}
                fetchPriority="high"
                className="max-h-48 max-w-full object-contain"
              />
            ) : (
              <span className="grid size-32 place-items-center rounded-3xl border bg-primary/5 font-display text-5xl text-primary">
                {brand.name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap gap-2">
              <Badge variant={brand.is_active ? "default" : "secondary"}>
                {brand.is_active ? "Active" : "Hidden"}
              </Badge>
              {brand.is_featured && (
                <Badge variant="outline">
                  <Star className="fill-primary text-primary" /> Featured
                </Badge>
              )}
            </div>
            <h2 className="mt-4 font-display text-3xl sm:text-4xl">{brand.name}</h2>
            <p className="mt-2 break-all text-sm text-muted-foreground">/{brand.slug}</p>
            <p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
              {brand.description || "No brand description has been added."}
            </p>
            <dl className="mt-6 grid grid-cols-3 gap-4 border-t pt-5 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Products</dt>
                <dd className="mt-1 text-xl font-semibold">{brand.product_count}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Active products</dt>
                <dd className="mt-1 text-xl font-semibold">{brand.published_product_count}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Inventory</dt>
                <dd className="mt-1 text-xl font-semibold">{brand.inventory_units}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Contact & placement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {brand.website_url ? (
              <a
                href={brand.website_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 break-all text-primary hover:underline"
              >
                <ExternalLink className="size-4 shrink-0" />
                {brand.website_url}
              </a>
            ) : (
              <p className="text-muted-foreground">No website added.</p>
            )}
            <p className="flex items-center gap-2">
              <Mail className="size-4 text-muted-foreground" />
              {brand.contact_email || "No contact email"}
            </p>
            <p className="flex items-center gap-2">
              <Phone className="size-4 text-muted-foreground" />
              {brand.contact_phone || "No contact phone"}
            </p>
            <p className="flex items-center gap-2 border-t pt-3 text-muted-foreground">
              <Award className="size-4" />
              Display order {brand.sort_order}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Search appearance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-lg text-primary">{brand.seo_title || brand.name}</p>
              <p className="my-1 break-all text-xs text-muted-foreground">
                andressco.com/brand/{brand.slug}
              </p>
              <p className="text-sm text-muted-foreground">
                {brand.seo_description || "No meta description has been added."}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package /> Assigned products
          </CardTitle>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No products are assigned. Choose this brand in the product editor.
            </p>
          ) : (
            <div className="grid gap-3">
              {products.map((product) => (
                <Link
                  to="/products/$productId"
                  params={{ productId: product.id }}
                  key={product.id}
                  className="flex items-center gap-4 rounded-xl border p-3 transition-colors hover:bg-muted/40"
                >
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt=""
                      width={56}
                      height={56}
                      loading="lazy"
                      className="size-12 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted">
                      <Package className="size-5 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{product.name}</p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {product.status} · {product.inventory_units} units
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium">
                    {formatMoney(product.sale_price ?? product.regular_price, product.currency)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
