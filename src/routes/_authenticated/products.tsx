import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FilePenLine,
  FilterX,
  LoaderCircle,
  MoreHorizontal,
  Package,
  PackageOpen,
  PackageX,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { assignProductBrand, brandOptionsQuery } from "@/lib/admin/brands";
import { formatDateTime, formatMoney } from "@/lib/admin/format";
import {
  DEFAULT_PRODUCT_FILTERS,
  PRODUCT_TYPES,
  assignProductCategory,
  categoryOptionsQuery,
  deleteProducts,
  exportProducts,
  productListQuery,
  productStatsQuery,
  productTypeOptionsQuery,
  setProductStatus,
  type CatalogProduct,
  type ProductFilters,
  type ProductSort,
  type ProductStatus,
} from "@/lib/admin/products";
import { storeBasicsQuery } from "@/lib/admin/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/products")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(productStatsQuery),
      context.queryClient.ensureQueryData(categoryOptionsQuery),
      context.queryClient.ensureQueryData(brandOptionsQuery),
      context.queryClient.ensureQueryData(productTypeOptionsQuery),
      context.queryClient.ensureQueryData(storeBasicsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Products — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Manage ANDRESSCO products, pricing, images, variants and inventory.",
      },
      { property: "og:title", content: "Products — ANDRESSCO Admin" },
      { property: "og:description", content: "Manage the complete ANDRESSCO product catalog." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProductsPage,
  errorComponent: ProductsError,
});

function ProductsError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Products could not be loaded</h2>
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

function StatusBadge({ product }: { product: CatalogProduct }) {
  if (product.out_of_stock)
    return (
      <Badge variant="outline" className="border-destructive/25 bg-destructive/5 text-destructive">
        Out of stock
      </Badge>
    );
  if (product.low_stock)
    return (
      <Badge variant="outline" className="border-warning/30 bg-warning/10 text-warning">
        Low stock
      </Badge>
    );
  if (product.status === "published")
    return (
      <Badge variant="outline" className="border-success/25 bg-success/10 text-success">
        Active
      </Badge>
    );
  return (
    <Badge variant="outline" className="capitalize text-muted-foreground">
      {product.status}
    </Badge>
  );
}

function ProductImage({ product, size = "md" }: { product: CatalogProduct; size?: "md" | "lg" }) {
  return product.image_url ? (
    <img
      src={product.image_url}
      alt={product.image_alt ?? product.name}
      className={cn(
        "shrink-0 rounded-xl border bg-muted object-cover",
        size === "lg" ? "size-16" : "size-11",
      )}
      loading="lazy"
    />
  ) : (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl border bg-muted text-muted-foreground",
        size === "lg" ? "size-16" : "size-11",
      )}
    >
      <Package className="size-5" aria-hidden="true" />
    </span>
  );
}

function ProductsPage() {
  const queryClient = useQueryClient();
  const { data: stats } = useSuspenseQuery(productStatsQuery);
  const { data: categories } = useSuspenseQuery(categoryOptionsQuery);
  const { data: brands } = useSuspenseQuery(brandOptionsQuery);
  const { data: savedTypes } = useSuspenseQuery(productTypeOptionsQuery);
  const { data: store } = useSuspenseQuery(storeBasicsQuery);
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_PRODUCT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CatalogProduct | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogProduct | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteConfirmation, setBulkDeleteConfirmation] = useState("");
  const [bulkCategory, setBulkCategory] = useState("none");
  const [bulkBrand, setBulkBrand] = useState("none");
  const [exporting, setExporting] = useState(false);
  const listQuery = useQuery(productListQuery(filters, page, perPage));
  const products = useMemo(() => listQuery.data?.products ?? [], [listQuery.data]);
  const count = listQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / perPage));
  const allSelected = products.length > 0 && products.every((product) => selected.has(product.id));
  const types = [...new Set([...PRODUCT_TYPES, ...savedTypes])].sort();
  const hasFilters =
    filters.search !== "" ||
    filters.category !== "all" ||
    filters.brand !== "all" ||
    filters.status !== "all" ||
    filters.stock !== "all" ||
    filters.productType !== "all";

  const changeFilters = (values: Partial<ProductFilters>) => {
    setFilters((current) => ({ ...current, ...values }));
    setPage(0);
    setSelected(new Set());
  };

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "product-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "product-type-options"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "dashboard-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brands"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brand-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brand-products"] }),
    ]);
  };

  const runStatus = async (ids: string[], status: ProductStatus) => {
    setActionLoading(`status-${status}`);
    try {
      await setProductStatus(ids, status);
      await refresh();
      setSelected(new Set());
      setArchiveTarget(null);
      toast.success(
        status === "published"
          ? "Selected products are active."
          : status === "draft"
            ? "Selected products moved to draft."
            : "Selected products archived.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The status could not be changed.");
    } finally {
      setActionLoading(null);
    }
  };

  const runDelete = async (ids: string[]) => {
    setActionLoading("delete");
    try {
      await deleteProducts(ids);
      await refresh();
      setSelected(new Set());
      setDeleteTarget(null);
      setBulkDeleteOpen(false);
      setDeleteConfirmation("");
      setBulkDeleteConfirmation("");
      toast.success(ids.length === 1 ? "Product deleted." : `${ids.length} products deleted.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The products could not be deleted.");
    } finally {
      setActionLoading(null);
    }
  };

  const runBulkCategory = async () => {
    setActionLoading("category");
    try {
      await assignProductCategory([...selected], bulkCategory);
      await refresh();
      setSelected(new Set());
      toast.success("Category assigned to the selected products.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The category could not be assigned.");
    } finally {
      setActionLoading(null);
    }
  };

  const runBulkBrand = async () => {
    setActionLoading("brand");
    try {
      await assignProductBrand([...selected], bulkBrand);
      await refresh();
      setSelected(new Set());
      toast.success("Brand assigned to the selected products.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The brand could not be assigned.");
    } finally {
      setActionLoading(null);
    }
  };

  const runExport = async () => {
    setExporting(true);
    try {
      const csv = await exportProducts(filters);
      const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `andressco-products-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Filtered product catalog exported.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The export failed.");
    } finally {
      setExporting(false);
    }
  };

  const statCards = [
    {
      label: "Total products",
      value: stats.total,
      hint: `${stats.archived} archived`,
      icon: Package,
    },
    {
      label: "Active products",
      value: stats.active,
      hint: stats.total
        ? `${Math.round((stats.active / stats.total) * 100)}% of catalog`
        : "No products yet",
      icon: Check,
    },
    {
      label: "Draft products",
      value: stats.draft,
      hint: "Not visible to shoppers",
      icon: FilePenLine,
    },
    {
      label: "Low stock",
      value: stats.low_stock,
      hint: "At or below alert level",
      icon: AlertTriangle,
      warning: stats.low_stock > 0,
    },
    {
      label: "Out of stock",
      value: stats.out_of_stock,
      hint: "No available units",
      icon: PackageX,
      warning: stats.out_of_stock > 0,
    },
    {
      label: "Inventory units",
      value: stats.inventory_units,
      hint: "Tracked active variants",
      icon: Boxes,
    },
  ];

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Catalog</p>
          <h2 className="mt-1 font-display text-3xl">
            Products<span className="text-primary">.</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Real inventory, pricing and media from your Supabase catalog.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={exporting} onClick={() => void runExport()}>
            {exporting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Export
          </Button>
          <Button asChild>
            <Link to="/products/new">
              <Plus className="size-4" /> Add product
            </Link>
          </Button>
        </div>
      </section>

      <section
        aria-label="Product statistics"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6"
      >
        {statCards.map((stat) => (
          <div key={stat.label} className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                  stat.warning ? "bg-warning/10 text-warning" : "bg-primary/10 text-primary",
                )}
              >
                <stat.icon className="size-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {stat.value.toLocaleString("en-BD")}
            </p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground">{stat.hint}</p>
          </div>
        ))}
      </section>

      <section className="glass rounded-2xl p-3 sm:p-4" aria-label="Product filters">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-[160px_150px_140px_140px_150px_160px_minmax(200px,1fr)]">
          <Select
            value={filters.category}
            onValueChange={(value) => changeFilters({ category: value })}
          >
            <SelectTrigger aria-label="Filter by category">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.brand} onValueChange={(value) => changeFilters({ brand: value })}>
            <SelectTrigger aria-label="Filter by brand">
              <SelectValue placeholder="All brands" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>
              {brands.map((brand) => (
                <SelectItem key={brand.id} value={brand.id}>
                  {brand.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.status}
            onValueChange={(value) => changeFilters({ status: value })}
          >
            <SelectTrigger aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="published">Active</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.stock} onValueChange={(value) => changeFilters({ stock: value })}>
            <SelectTrigger aria-label="Filter by stock">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stock levels</SelectItem>
              <SelectItem value="in">In stock</SelectItem>
              <SelectItem value="low">Low stock</SelectItem>
              <SelectItem value="out">Out of stock</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={filters.productType}
            onValueChange={(value) => changeFilters({ productType: value })}
          >
            <SelectTrigger aria-label="Filter by product type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All product types</SelectItem>
              {types.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.sort}
            onValueChange={(value) => changeFilters({ sort: value as ProductSort })}
          >
            <SelectTrigger aria-label="Sort products">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="name">Product name</SelectItem>
              <SelectItem value="price_asc">Price: low to high</SelectItem>
              <SelectItem value="price_desc">Price: high to low</SelectItem>
              <SelectItem value="inventory_high">Highest inventory</SelectItem>
              <SelectItem value="inventory_low">Lowest inventory</SelectItem>
              <SelectItem value="updated">Recently updated</SelectItem>
            </SelectContent>
          </Select>
          <form
            className="relative sm:col-span-2 lg:col-span-4 2xl:col-span-1"
            onSubmit={(event) => {
              event.preventDefault();
              changeFilters({ search: searchDraft });
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              className="pl-9 pr-20"
              placeholder="Search name, SKU, description"
              aria-label="Search products"
            />
            <Button type="submit" size="sm" variant="ghost" className="absolute right-1 top-1 h-7">
              Search
            </Button>
          </form>
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 text-muted-foreground"
            onClick={() => {
              setSearchDraft("");
              changeFilters(DEFAULT_PRODUCT_FILTERS);
            }}
          >
            <FilterX className="size-4" /> Clear all filters
          </Button>
        )}
      </section>

      <section className="glass overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
              Product list
            </p>
            <h3 className="mt-0.5 font-display text-lg">
              {count.toLocaleString("en-BD")} matching products
            </h3>
          </div>
          {listQuery.isFetching && (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" /> Updating
            </span>
          )}
        </div>

        {selected.size > 0 && (
          <div className="border-b bg-primary/5 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-semibold">{selected.size} selected</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void runStatus([...selected], "published")}
              >
                <Check className="size-3.5" /> Activate
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void runStatus([...selected], "draft")}
              >
                Move to draft
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void runStatus([...selected], "archived")}
              >
                <Archive className="size-3.5" /> Archive
              </Button>
              <div className="flex items-center gap-1">
                <Select value={bulkCategory} onValueChange={setBulkCategory}>
                  <SelectTrigger className="h-8 w-36" aria-label="Bulk category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No category</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionLoading === "category"}
                  onClick={() => void runBulkCategory()}
                >
                  Assign
                </Button>
              </div>
              <div className="flex items-center gap-1">
                <Select value={bulkBrand} onValueChange={setBulkBrand}>
                  <SelectTrigger className="h-8 w-32" aria-label="Bulk brand">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No brand</SelectItem>
                    {brands.map((brand) => (
                      <SelectItem key={brand.id} value={brand.id}>
                        {brand.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionLoading === "brand"}
                  onClick={() => void runBulkBrand()}
                >
                  Assign
                </Button>
              </div>
              <Button size="sm" variant="destructive" onClick={() => setBulkDeleteOpen(true)}>
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </div>
          </div>
        )}

        {listQuery.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : listQuery.isError ? (
          <div className="p-8 text-center">
            <p className="text-sm text-destructive">
              {listQuery.error instanceof Error
                ? listQuery.error.message
                : "Products could not be loaded."}
            </p>
            <Button variant="outline" className="mt-4" onClick={() => void listQuery.refetch()}>
              Try again
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <PackageOpen className="size-7" />
            </span>
            <h3 className="mt-4 font-display text-xl">
              {hasFilters ? "No products match" : "Your catalog is ready"}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {hasFilters
                ? "Clear or change the filters to see more products."
                : "Add your first real product. No sample products have been inserted."}
            </p>
            {hasFilters ? (
              <Button
                className="mt-5"
                onClick={() => {
                  setSearchDraft("");
                  changeFilters(DEFAULT_PRODUCT_FILTERS);
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button asChild className="mt-5">
                <Link to="/products/new">
                  <Plus className="size-4" /> Add product
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow className="bg-muted/35 hover:bg-muted/35">
                    <TableHead className="w-12 pl-5">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={(checked) =>
                          setSelected(
                            checked ? new Set(products.map((product) => product.id)) : new Set(),
                          )
                        }
                        aria-label="Select all products on this page"
                      />
                    </TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Category / brand</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Inventory</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Modified</TableHead>
                    <TableHead className="w-14">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => (
                    <TableRow
                      key={product.id}
                      data-state={selected.has(product.id) ? "selected" : undefined}
                    >
                      <TableCell className="pl-5">
                        <Checkbox
                          checked={selected.has(product.id)}
                          onCheckedChange={(checked) =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (checked) next.add(product.id);
                              else next.delete(product.id);
                              return next;
                            })
                          }
                          aria-label={`Select ${product.name}`}
                        />
                      </TableCell>
                      <TableCell>
                        <Link
                          to="/products/$productId"
                          params={{ productId: product.id }}
                          className="group flex min-w-52 items-center gap-3"
                        >
                          <ProductImage product={product} />
                          <span className="min-w-0">
                            <span className="block max-w-56 truncate font-semibold group-hover:text-primary">
                              {product.name}
                            </span>
                            <span className="block max-w-56 truncate text-xs text-muted-foreground">
                              {product.slug}
                            </span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-40">
                        <span
                          className="block truncate font-mono text-xs"
                          title={product.skus ?? undefined}
                        >
                          {product.skus || "—"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {product.variant_count} variant{product.variant_count === 1 ? "" : "s"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="block max-w-32 truncate">
                          {product.category_name || "Uncategorized"}
                        </span>
                        <span className="block max-w-32 truncate text-xs text-muted-foreground">
                          {product.brand_name || "No brand"} · {product.product_type}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="block font-medium">
                          {formatMoney(product.regular_price, product.currency)}
                        </span>
                        {product.sale_price !== null && (
                          <span className="block text-xs text-primary">
                            Sale {formatMoney(product.sale_price, product.currency)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge product={product} />
                        {product.out_of_stock || product.low_stock ? (
                          <span className="mt-1 block text-[11px] capitalize text-muted-foreground">
                            {product.status}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            product.out_of_stock
                              ? "text-destructive"
                              : product.low_stock
                                ? "text-warning"
                                : "text-success",
                          )}
                        >
                          {product.inventory_units} units
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground 2xl:table-cell">
                        {formatDateTime(product.updated_at, store.timezone)}
                      </TableCell>
                      <TableCell>
                        <ProductActions
                          product={product}
                          onArchive={() => setArchiveTarget(product)}
                          onDelete={() => setDeleteTarget(product)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {products.map((product) => (
                <li key={product.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      className="mt-4"
                      checked={selected.has(product.id)}
                      onCheckedChange={(checked) =>
                        setSelected((current) => {
                          const next = new Set(current);
                          if (checked) next.add(product.id);
                          else next.delete(product.id);
                          return next;
                        })
                      }
                      aria-label={`Select ${product.name}`}
                    />
                    <ProductImage product={product} size="lg" />
                    <div className="min-w-0 flex-1">
                      <Link
                        to="/products/$productId"
                        params={{ productId: product.id }}
                        className="block truncate font-semibold"
                      >
                        {product.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {product.skus || "No SKU"}
                      </p>
                      <div className="mt-2">
                        <StatusBadge product={product} />
                      </div>
                    </div>
                    <ProductActions
                      product={product}
                      onArchive={() => setArchiveTarget(product)}
                      onDelete={() => setDeleteTarget(product)}
                    />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 pl-7 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Price</dt>
                      <dd className="font-medium">
                        {formatMoney(product.sale_price ?? product.regular_price, product.currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Inventory</dt>
                      <dd className="font-medium">{product.inventory_units} units</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Category</dt>
                      <dd>{product.category_name || "Uncategorized"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Brand</dt>
                      <dd>{product.brand_name || "No brand"}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-muted-foreground">
            {count === 0
              ? "0 products"
              : `${page * perPage + 1}–${Math.min((page + 1) * perPage, count)} of ${count}`}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="rows-per-page" className="text-xs text-muted-foreground">
                Rows
              </Label>
              <Select
                value={String(perPage)}
                onValueChange={(value) => {
                  setPerPage(Number(value));
                  setPage(0);
                  setSelected(new Set());
                }}
              >
                <SelectTrigger id="rows-per-page" className="h-8 w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <span className="text-xs text-muted-foreground">
              Page {Math.min(page + 1, totalPages)} / {totalPages}
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={page === 0}
                onClick={() => {
                  setPage((current) => Math.max(0, current - 1));
                  setSelected(new Set());
                }}
                aria-label="Previous page"
              >
                <ArrowLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={page + 1 >= totalPages}
                onClick={() => {
                  setPage((current) => current + 1);
                  setSelected(new Set());
                }}
                aria-label="Next page"
              >
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </section>

      <AlertDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {archiveTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The product will be unavailable to shoppers. Its inventory, orders and history will be
              preserved, and you can restore it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={actionLoading === "status-archived"}
              onClick={(event) => {
                event.preventDefault();
                if (archiveTarget) void runStatus([archiveTarget.id], "archived");
              }}
            >
              Archive product
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteConfirmation("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              Permanently delete this product?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes {deleteTarget?.name}, its variants and images. Past order-line snapshots
              remain. Products that have ever held stock cannot be deleted, because stock records
              are permanent. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
            <Label htmlFor="delete-product-name" className="text-xs">
              Type the exact product name to confirm
            </Label>
            <Input
              id="delete-product-name"
              className="mt-2"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              autoComplete="off"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={
                !deleteTarget ||
                deleteConfirmation !== deleteTarget.name ||
                actionLoading === "delete"
              }
              onClick={(event) => {
                event.preventDefault();
                if (deleteTarget) void runDelete([deleteTarget.id]);
              }}
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => {
          setBulkDeleteOpen(open);
          if (!open) setBulkDeleteConfirmation("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              Delete {selected.size} selected products?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes only the selected products and their catalog records. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
            <Label htmlFor="bulk-delete-confirmation" className="text-xs">
              Type DELETE to confirm
            </Label>
            <Input
              id="bulk-delete-confirmation"
              className="mt-2"
              value={bulkDeleteConfirmation}
              onChange={(event) => setBulkDeleteConfirmation(event.target.value)}
              autoComplete="off"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={bulkDeleteConfirmation !== "DELETE" || actionLoading === "delete"}
              onClick={(event) => {
                event.preventDefault();
                void runDelete([...selected]);
              }}
            >
              Delete selected products
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProductActions({
  product,
  onArchive,
  onDelete,
}: {
  product: CatalogProduct;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for ${product.name}`}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link to="/products/$productId" params={{ productId: product.id }}>
            <Eye className="size-4" /> View product
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to="/products/$productId/edit"
            params={{ productId: product.id }}
            search={{ duplicate: false }}
          >
            <FilePenLine className="size-4" /> Edit product
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to="/products/$productId/edit"
            params={{ productId: product.id }}
            search={{ duplicate: true }}
          >
            <Copy className="size-4" /> Duplicate product
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onArchive} disabled={product.status === "archived"}>
          <Archive className="size-4" /> Archive product
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onDelete}>
          <Trash2 className="size-4" /> Delete product
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
