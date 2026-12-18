import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Boxes,
  Check,
  Eye,
  EyeOff,
  FilterX,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  brandListQuery,
  brandStatsQuery,
  deleteBrand,
  updateBrand,
  type BrandRecord,
} from "@/lib/admin/brands";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/brands")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(brandListQuery()),
      context.queryClient.ensureQueryData(brandStatsQuery()),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Brands — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Manage ANDRESSCO brands, logos, visibility and product assignments.",
      },
      { property: "og:title", content: "Brands — ANDRESSCO Admin" },
      {
        property: "og:description",
        content: "Advanced brand management for the ANDRESSCO catalog.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: BrandsPage,
  errorComponent: BrandsError,
  notFoundComponent: () => (
    <p className="text-sm text-muted-foreground">This admin page is unavailable.</p>
  ),
});

function BrandsError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Brands could not be loaded</h2>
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

function BrandLogo({ brand, large = false }: { brand: BrandRecord; large?: boolean }) {
  return brand.logo_url ? (
    <img
      src={brand.logo_url}
      alt={`${brand.name} logo`}
      width={large ? 96 : 48}
      height={large ? 96 : 48}
      loading="lazy"
      className={cn(
        "shrink-0 rounded-xl border bg-card object-contain p-1.5",
        large ? "size-20" : "size-11",
      )}
    />
  ) : (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl border bg-primary/5 font-display text-primary",
        large ? "size-20 text-2xl" : "size-11 text-sm",
      )}
    >
      {brand.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function BrandsPage() {
  const queryClient = useQueryClient();
  const { data: brands } = useSuspenseQuery(brandListQuery());
  const { data: stats } = useSuspenseQuery(brandStatsQuery());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("order");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [working, setWorking] = useState(false);
  const [deleting, setDeleting] = useState<BrandRecord[]>([]);
  const [reassignTo, setReassignTo] = useState("none");
  const [bulkOrder, setBulkOrder] = useState("0");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return brands
      .filter((brand) => {
        if (
          term &&
          !`${brand.name} ${brand.slug} ${brand.description ?? ""} ${brand.contact_email ?? ""}`
            .toLowerCase()
            .includes(term)
        )
          return false;
        if (filter === "active") return brand.is_active;
        if (filter === "hidden") return !brand.is_active;
        if (filter === "featured") return brand.is_featured;
        if (filter === "unassigned") return brand.product_count === 0;
        return true;
      })
      .sort((a, b) => {
        if (sort === "name") return a.name.localeCompare(b.name);
        if (sort === "products")
          return b.product_count - a.product_count || a.name.localeCompare(b.name);
        if (sort === "inventory")
          return b.inventory_units - a.inventory_units || a.name.localeCompare(b.name);
        if (sort === "newest") return b.created_at.localeCompare(a.created_at);
        return a.sort_order - b.sort_order || a.name.localeCompare(b.name);
      });
  }, [brands, search, filter, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);
  const allSelected = visible.length > 0 && visible.every((brand) => selected.has(brand.id));
  const topBrands = [...brands]
    .filter((brand) => brand.product_count > 0)
    .sort((a, b) => b.product_count - a.product_count)
    .slice(0, 3);
  const deletingIds = new Set(deleting.map((brand) => brand.id));
  const reassignOptions = brands.filter((brand) => brand.is_active && !deletingIds.has(brand.id));
  const needsReassignment = deleting.some((brand) => brand.product_count > 0);
  const hasFilters = Boolean(search) || filter !== "all";

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "brands"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brand-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brand-options"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "brand-products"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
    ]);
  }

  async function quickUpdate(
    brand: BrandRecord,
    patch: { is_active?: boolean; is_featured?: boolean },
  ) {
    try {
      await updateBrand(brand.id, patch);
      await refresh();
      toast.success(`${brand.name} updated.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Brand update failed.");
    }
  }

  async function runBulk(patch: { is_active?: boolean; is_featured?: boolean }, label: string) {
    const ids = [...selected];
    setWorking(true);
    const failed: string[] = [];
    for (const id of ids) {
      try {
        await updateBrand(id, patch);
      } catch {
        failed.push(brands.find((brand) => brand.id === id)?.name ?? id);
      }
    }
    await refresh();
    setWorking(false);
    setSelected(new Set());
    if (ids.length > failed.length)
      toast.success(`${label}: ${ids.length - failed.length} brands.`);
    if (failed.length) toast.error(`Not changed: ${failed.join(", ")}.`);
  }

  async function applyBulkOrder() {
    const start = Number(bulkOrder);
    if (!Number.isInteger(start) || start < 0) {
      toast.error("Enter a non-negative starting order.");
      return;
    }
    const ids = brands
      .filter((brand) => selected.has(brand.id))
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((brand) => brand.id);
    setWorking(true);
    const failed: string[] = [];
    for (const [index, id] of ids.entries()) {
      try {
        await updateBrand(id, { sort_order: start + index });
      } catch {
        failed.push(id);
      }
    }
    await refresh();
    setWorking(false);
    setSelected(new Set());
    if (failed.length) toast.error(`${failed.length} brands could not be reordered.`);
    else toast.success("Display order updated.");
  }

  async function confirmDelete() {
    if (needsReassignment && reassignTo === "none") {
      toast.error("Choose an active brand to receive the assigned products.");
      return;
    }
    setWorking(true);
    const failed: string[] = [];
    let succeeded = 0;
    for (const brand of deleting) {
      try {
        await deleteBrand(brand.id, reassignTo === "none" ? null : reassignTo);
        succeeded += 1;
      } catch (error) {
        failed.push(`${brand.name}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
    await refresh();
    setWorking(false);
    setDeleting([]);
    setSelected(new Set());
    setReassignTo("none");
    if (succeeded) toast.success(`${succeeded} ${succeeded === 1 ? "brand" : "brands"} deleted.`);
    if (failed.length) toast.error(failed.join(" · "), { duration: 10000 });
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const actions = (brand: BrandRecord) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for ${brand.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link to="/brands/$brandId" params={{ brandId: brand.id }}>
            <Eye /> View brand
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/brands/$brandId/edit" params={{ brandId: brand.id }}>
            <Pencil /> Edit brand
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void quickUpdate(brand, { is_featured: !brand.is_featured })}
        >
          <Star /> {brand.is_featured ? "Unfeature" : "Feature"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void quickUpdate(brand, { is_active: !brand.is_active })}>
          {brand.is_active ? <EyeOff /> : <Eye />} {brand.is_active ? "Hide" : "Show"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => {
            setDeleting([brand]);
            setReassignTo("none");
          }}
        >
          <Trash2 /> Delete safely
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const statCards = [
    { label: "Total brands", value: stats.total, hint: `${stats.active} active`, icon: Award },
    { label: "Active brands", value: stats.active, hint: "Readable by visitors", icon: Check },
    { label: "Featured brands", value: stats.featured, hint: "Marked for placement", icon: Star },
    {
      label: "Branded products",
      value: stats.branded_products,
      hint: "Live product assignments",
      icon: Package,
    },
    {
      label: "Brand inventory",
      value: stats.inventory_units,
      hint: "Tracked variant units",
      icon: Boxes,
    },
  ];

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Catalog identity
          </p>
          <h2 className="mt-1 font-display text-3xl">
            Brands<span className="text-primary">.</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Real brand identities and product assignments from your catalog.
          </p>
        </div>
        <Button asChild>
          <Link to="/brands/new">
            <Plus className="size-4" /> Add brand
          </Link>
        </Button>
      </section>

      <section
        aria-label="Brand statistics"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5"
      >
        {statCards.map((stat) => (
          <div key={stat.label} className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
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

      {topBrands.length > 0 && (
        <section className="glass rounded-2xl p-4 sm:p-5" aria-label="Brand product coverage">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
            Brand coverage
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {topBrands.map((brand) => (
              <Link
                key={brand.id}
                to="/brands/$brandId"
                params={{ brandId: brand.id }}
                className="flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/30"
              >
                <BrandLogo brand={brand} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{brand.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {brand.product_count} products · {brand.inventory_units} units
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="glass rounded-2xl p-3 sm:p-4" aria-label="Brand filters">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_180px_180px]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="pl-9"
              placeholder="Search name, slug or description"
              aria-label="Search brands"
            />
          </div>
          <Select
            value={filter}
            onValueChange={(value) => {
              setFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter brands">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="hidden">Hidden</SelectItem>
              <SelectItem value="featured">Featured</SelectItem>
              <SelectItem value="unassigned">No products</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger aria-label="Sort brands">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="order">Display order</SelectItem>
              <SelectItem value="name">Brand name</SelectItem>
              <SelectItem value="products">Most products</SelectItem>
              <SelectItem value="inventory">Most inventory</SelectItem>
              <SelectItem value="newest">Newest first</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => {
              setSearch("");
              setFilter("all");
              setPage(1);
            }}
          >
            <FilterX /> Clear filters
          </Button>
        )}
      </section>

      <section className="glass overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
              Brand portfolio
            </p>
            <h3 className="mt-0.5 font-display text-lg">{filtered.length} matching brands</h3>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-primary/5 px-4 py-3 sm:px-5">
            <span className="mr-1 text-sm font-semibold">{selected.size} selected</span>
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => void runBulk({ is_active: true }, "Made visible")}
            >
              <Eye /> Show
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => void runBulk({ is_active: false }, "Hidden")}
            >
              <EyeOff /> Hide
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => void runBulk({ is_featured: true }, "Featured")}
            >
              <Star /> Feature
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={working}
              onClick={() => void runBulk({ is_featured: false }, "Unfeatured")}
            >
              Unfeature
            </Button>
            <div className="flex items-center gap-1">
              <Input
                aria-label="Bulk starting display order"
                type="number"
                min="0"
                value={bulkOrder}
                onChange={(event) => setBulkOrder(event.target.value)}
                className="h-8 w-20"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={working}
                onClick={() => void applyBulkOrder()}
              >
                Set order
              </Button>
            </div>
            <Button
              size="sm"
              variant="destructive"
              disabled={working}
              onClick={() => {
                setDeleting(brands.filter((brand) => selected.has(brand.id)));
                setReassignTo("none");
              }}
            >
              <Trash2 /> Delete
            </Button>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Award className="size-7" />
            </span>
            <h3 className="mt-4 font-display text-xl">
              {hasFilters ? "No brands match" : "Add your first brand"}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {hasFilters
                ? "Clear or change the filters to see more brands."
                : "Create a real brand identity. No sample brands have been inserted."}
            </p>
            {hasFilters ? (
              <Button
                className="mt-5"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button asChild className="mt-5">
                <Link to="/brands/new">
                  <Plus /> Add brand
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
                            checked ? new Set(visible.map((brand) => brand.id)) : new Set(),
                          )
                        }
                        aria-label="Select all brands on this page"
                      />
                    </TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>Products</TableHead>
                    <TableHead>Inventory</TableHead>
                    <TableHead>Placement</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead className="w-14">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((brand) => (
                    <TableRow
                      key={brand.id}
                      data-state={selected.has(brand.id) ? "selected" : undefined}
                    >
                      <TableCell className="pl-5">
                        <Checkbox
                          checked={selected.has(brand.id)}
                          onCheckedChange={() => toggleSelected(brand.id)}
                          aria-label={`Select ${brand.name}`}
                        />
                      </TableCell>
                      <TableCell>
                        <Link
                          to="/brands/$brandId"
                          params={{ brandId: brand.id }}
                          className="group flex min-w-52 items-center gap-3"
                        >
                          <BrandLogo brand={brand} />
                          <span className="min-w-0">
                            <span className="block max-w-56 truncate font-semibold group-hover:text-primary">
                              {brand.name}
                            </span>
                            <span className="block max-w-56 truncate text-xs text-muted-foreground">
                              /{brand.slug}
                            </span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold">{brand.product_count}</span>
                        <span className="block text-xs text-muted-foreground">
                          {brand.published_product_count} active
                        </span>
                      </TableCell>
                      <TableCell>{brand.inventory_units} units</TableCell>
                      <TableCell>
                        {brand.is_featured ? (
                          <Badge variant="outline">
                            <Star className="size-3 fill-primary text-primary" /> Featured
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">Standard</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={brand.is_active ? "default" : "secondary"}>
                          {brand.is_active ? "Active" : "Hidden"}
                        </Badge>
                      </TableCell>
                      <TableCell>{brand.sort_order}</TableCell>
                      <TableCell>{actions(brand)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {visible.map((brand) => (
                <li key={brand.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      className="mt-4"
                      checked={selected.has(brand.id)}
                      onCheckedChange={() => toggleSelected(brand.id)}
                      aria-label={`Select ${brand.name}`}
                    />
                    <BrandLogo brand={brand} large />
                    <div className="min-w-0 flex-1">
                      <Link
                        to="/brands/$brandId"
                        params={{ brandId: brand.id }}
                        className="block truncate font-semibold"
                      >
                        {brand.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">/{brand.slug}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant={brand.is_active ? "default" : "secondary"}>
                          {brand.is_active ? "Active" : "Hidden"}
                        </Badge>
                        {brand.is_featured && <Badge variant="outline">Featured</Badge>}
                      </div>
                    </div>
                    {actions(brand)}
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-3 pl-7 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Products</dt>
                      <dd className="font-medium">{brand.product_count}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Inventory</dt>
                      <dd className="font-medium">{brand.inventory_units}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Order</dt>
                      <dd className="font-medium">{brand.sort_order}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-col gap-3 border-t px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-muted-foreground">
            {filtered.length === 0
              ? "0 brands"
              : `${(currentPage - 1) * perPage + 1}–${Math.min(currentPage * perPage, filtered.length)} of ${filtered.length}`}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="brand-rows" className="text-xs text-muted-foreground">
                Rows
              </Label>
              <Select
                value={String(perPage)}
                onValueChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                  setSelected(new Set());
                }}
              >
                <SelectTrigger id="brand-rows" className="h-8 w-20">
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
              Page {currentPage} / {pages}
            </span>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                aria-label="Previous page"
              >
                <ArrowLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={currentPage >= pages}
                onClick={() => setPage(currentPage + 1)}
                aria-label="Next page"
              >
                <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      </section>

      <AlertDialog
        open={deleting.length > 0}
        onOpenChange={(open) => {
          if (!open && !working) setDeleting([]);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {deleting.length === 1 ? deleting[0]?.name : `${deleting.length} brands`}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Products are never deleted. Any assigned products must be moved to another active
              brand first. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {needsReassignment && (
            <div className="grid gap-2">
              <Label htmlFor="reassign-brand">Reassign products to</Label>
              <Select value={reassignTo} onValueChange={setReassignTo}>
                <SelectTrigger id="reassign-brand" className="w-full">
                  <SelectValue placeholder="Choose an active brand" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Choose an active brand</SelectItem>
                  {reassignOptions.map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={working || (needsReassignment && reassignTo === "none")}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {working ? "Deleting…" : "Delete safely"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
