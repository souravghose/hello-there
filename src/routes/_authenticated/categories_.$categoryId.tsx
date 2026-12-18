import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  EyeOff,
  Folder,
  Pencil,
  Plus,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { categoryListQuery, categoryProductsQuery, updateCategory } from "@/lib/admin/categories";
import type { CategoryRecord } from "@/lib/admin/categories";

export const Route = createFileRoute("/_authenticated/categories_/$categoryId")({
  head: () => ({
    meta: [
      { title: "Category details | ANDRESSCO Admin" },
      {
        name: "description",
        content: "Inspect ANDRESSCO category details, subcategories and assigned products.",
      },
      { property: "og:title", content: "Category details | ANDRESSCO Admin" },
      { property: "og:description", content: "Category hierarchy and product assignments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CategoryDetailsPage,
});

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(value);

function CategoryDetailsPage() {
  const { categoryId } = Route.useParams();
  const { data: categories = [], isLoading } = useQuery(categoryListQuery());
  const products = useQuery(categoryProductsQuery(categoryId));
  const queryClient = useQueryClient();
  const category = categories.find((item) => item.id === categoryId);
  const children = categories
    .filter((item) => item.parent_id === categoryId)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-category-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-category-products", categoryId] }),
    ]);
  }
  async function patch(values: {
    is_active?: boolean;
    is_featured?: boolean;
    archived_at?: string | null;
    sort_order?: number;
  }) {
    try {
      await updateCategory(categoryId, values);
      await refresh();
      toast.success("Category updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Update failed.");
    }
  }
  async function reorder(item: CategoryRecord, direction: -1 | 1) {
    const index = children.findIndex((child) => child.id === item.id);
    const neighbor = children[index + direction];
    if (!neighbor) return;
    try {
      await updateCategory(item.id, { sort_order: neighbor.sort_order });
      await updateCategory(neighbor.id, { sort_order: item.sort_order });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reorder subcategories.");
    }
  }

  if (isLoading)
    return (
      <div className="grid h-64 place-items-center text-muted-foreground">Loading category…</div>
    );
  if (!category)
    return (
      <Card>
        <CardContent className="grid justify-items-center gap-4 p-10">
          <p>This category is unavailable.</p>
          <Button asChild variant="outline">
            <Link to="/categories">Back to categories</Link>
          </Button>
        </CardContent>
      </Card>
    );

  return (
    <div className="grid gap-6">
      <div>
        <Button asChild variant="ghost" className="mb-3 -ml-3">
          <Link to="/categories">
            <ArrowLeft /> All categories
          </Link>
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
              {category.parent_name
                ? `${category.parent_name} / Subcategory`
                : "Top-level category"}
            </p>
            <h1 className="font-serif text-3xl">{category.name}</h1>
            <p className="mt-2 text-sm text-muted-foreground">/{category.slug}</p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to="/categories/$categoryId/edit" params={{ categoryId: category.id }}>
                <Pencil /> Edit
              </Link>
            </Button>
            <Button asChild disabled={Boolean(category.archived_at)}>
              <Link to="/categories/new" search={{ parent: category.id }}>
                <Plus /> Add subcategory
              </Link>
            </Button>
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card className="overflow-hidden">
          <div className="aspect-[16/9] bg-muted">
            {category.image_url ? (
              <img
                src={category.image_url}
                alt={category.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="grid h-full place-items-center text-muted-foreground">
                <Folder className="size-10" />
              </div>
            )}
          </div>
          <CardContent className="grid gap-4 p-5">
            <div className="flex flex-wrap gap-2">
              <Badge
                variant={
                  category.archived_at ? "secondary" : category.is_active ? "default" : "outline"
                }
              >
                {category.archived_at ? "Archived" : category.is_active ? "Visible" : "Hidden"}
              </Badge>
              {category.is_featured && (
                <Badge variant="outline">
                  <Star /> Featured
                </Badge>
              )}
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              {category.description || "No description has been added."}
            </p>
            <dl className="grid grid-cols-2 gap-4 border-t pt-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Products</dt>
                <dd className="mt-1 text-xl font-medium">{category.product_count}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Subcategories</dt>
                <dd className="mt-1 text-xl font-medium">{category.child_count}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Display order</dt>
                <dd className="mt-1">{category.sort_order}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="mt-1">
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
                    new Date(category.created_at),
                  )}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              {!category.archived_at && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => patch({ is_active: !category.is_active })}
                >
                  {category.is_active ? <EyeOff /> : <Eye />}
                  {category.is_active ? "Hide" : "Show"}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => patch({ is_featured: !category.is_featured })}
              >
                <Star />
                {category.is_featured ? "Unfeature" : "Feature"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  patch(
                    category.archived_at
                      ? { archived_at: null, is_active: true }
                      : { archived_at: new Date().toISOString(), is_active: false },
                  )
                }
              >
                {category.archived_at ? <ArchiveRestore /> : <Archive />}
                {category.archived_at ? "Restore" : "Archive"}
              </Button>
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Search appearance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="text-lg text-primary">{category.seo_title || category.name}</p>
                <p className="my-1 text-xs text-muted-foreground">
                  andressco.com/category/{category.slug}
                </p>
                <p className="text-sm text-muted-foreground">
                  {category.seo_description || "No meta description has been added."}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Subcategories</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {children.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No subcategories yet.
                </p>
              ) : (
                children.map((child, index) => (
                  <div key={child.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        to="/categories/$categoryId"
                        params={{ categoryId: child.id }}
                        className="font-medium hover:underline"
                      >
                        {child.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {child.product_count} products · order {child.sort_order}
                      </p>
                    </div>
                    <Badge
                      variant={child.is_active && !child.archived_at ? "default" : "secondary"}
                    >
                      {child.archived_at ? "Archived" : child.is_active ? "Visible" : "Hidden"}
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={index === 0}
                      onClick={() => reorder(child, -1)}
                      aria-label={`Move ${child.name} up`}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={index === children.length - 1}
                      onClick={() => reorder(child, 1)}
                      aria-label={`Move ${child.name} down`}
                    >
                      <ArrowDown />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Assigned products</CardTitle>
        </CardHeader>
        <CardContent>
          {products.isLoading ? (
            <p className="text-muted-foreground">Loading products…</p>
          ) : products.error ? (
            <p className="text-destructive">Products could not be loaded.</p>
          ) : !products.data?.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No products are assigned. Choose this category in the product editor.
            </p>
          ) : (
            <div className="grid gap-3">
              {products.data.map((product) => (
                <Link
                  to="/products/$productId"
                  params={{ productId: product.id }}
                  key={product.id}
                  className="flex items-center gap-4 rounded-lg border p-3 transition-colors hover:bg-muted/40"
                >
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt=""
                      className="size-12 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="size-12 rounded-lg bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{product.name}</p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {product.status} · {product.inventory_units} units
                    </p>
                  </div>
                  <p className="text-sm font-medium">
                    {money(product.sale_price ?? product.regular_price, product.currency)}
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
