import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  ImageOff,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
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
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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
  categoryListQuery,
  categoryStatsQuery,
  deleteCategory,
  flattenCategoryTree,
  updateCategory,
} from "@/lib/admin/categories";
import type { CategoryNode, CategoryRecord } from "@/lib/admin/categories";

export const Route = createFileRoute("/_authenticated/categories")({
  head: () => ({
    meta: [
      { title: "Categories | ANDRESSCO Admin" },
      {
        name: "description",
        content:
          "Manage ANDRESSCO category hierarchy, visibility, images, SEO and product assignments.",
      },
      { property: "og:title", content: "Categories | ANDRESSCO Admin" },
      {
        property: "og:description",
        content: "Advanced category management for the ANDRESSCO catalog.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CategoriesPage,
});

const date = (value: string) =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));

function CategoriesPage() {
  const { data: categories = [], isLoading, error, refetch } = useQuery(categoryListQuery());
  const stats = useQuery(categoryStatsQuery());
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("order");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [deleting, setDeleting] = useState<CategoryRecord[]>([]);
  const [reassignTo, setReassignTo] = useState("none");
  const [bulkOrder, setBulkOrder] = useState("0");
  const [working, setWorking] = useState(false);

  const filtered = useMemo(
    () =>
      categories.filter((category) => {
        const term = search.toLowerCase().trim();
        if (
          term &&
          !`${category.name} ${category.slug} ${category.description ?? ""}`
            .toLowerCase()
            .includes(term)
        )
          return false;
        if (filter === "top") return !category.parent_id;
        if (filter === "sub") return Boolean(category.parent_id);
        if (filter === "featured") return category.is_featured;
        if (filter === "visible") return category.is_active && !category.archived_at;
        if (filter === "hidden") return !category.is_active && !category.archived_at;
        if (filter === "archived") return Boolean(category.archived_at);
        return true;
      }),
    [categories, search, filter],
  );
  const tree = useMemo(
    () => flattenCategoryTree(filtered, expanded, sort),
    [filtered, expanded, sort],
  );
  const pages = Math.max(1, Math.ceil(tree.length / perPage));
  const currentPage = Math.min(page, pages);
  const visible = tree.slice((currentPage - 1) * perPage, currentPage * perPage);
  const allVisibleSelected = visible.length > 0 && visible.every((item) => selected.has(item.id));
  const deletingIds = new Set(deleting.map((item) => item.id));
  const reassignOptions = categories.filter(
    (item) => !deletingIds.has(item.id) && !item.archived_at,
  );
  const needsReassignment = deleting.some((item) => item.product_count > 0);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-category-stats"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-category-products"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "category-options"] }),
    ]);
  }
  function toggleExpanded(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function runBulk(
    patch: { is_active?: boolean; is_featured?: boolean; archived_at?: string | null },
    success: string,
  ) {
    const ids = [...selected];
    setWorking(true);
    const failed: string[] = [];
    for (const id of ids) {
      try {
        await updateCategory(id, patch);
      } catch {
        failed.push(categories.find((item) => item.id === id)?.name ?? id);
      }
    }
    await refresh();
    setWorking(false);
    setSelected(new Set());
    if (ids.length > failed.length)
      toast.success(`${success}: ${ids.length - failed.length} categories.`);
    if (failed.length) toast.error(`Not changed: ${failed.join(", ")}.`);
  }
  async function applyBulkOrder() {
    const start = Number(bulkOrder);
    if (!Number.isInteger(start) || start < 0) {
      toast.error("Enter a non-negative starting order.");
      return;
    }
    const ids = categories
      .filter((item) => selected.has(item.id))
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => item.id);
    setWorking(true);
    const failed: string[] = [];
    for (const [index, id] of ids.entries()) {
      try {
        await updateCategory(id, { sort_order: start + index });
      } catch {
        failed.push(id);
      }
    }
    await refresh();
    setWorking(false);
    setSelected(new Set());
    toast[failed.length ? "error" : "success"](
      failed.length
        ? `${failed.length} categories could not be reordered.`
        : "Display order updated.",
    );
  }
  async function confirmDelete() {
    if (needsReassignment && reassignTo === "none") {
      toast.error("Choose a category to receive the assigned products.");
      return;
    }
    setWorking(true);
    const failed: string[] = [];
    let succeeded = 0;
    for (const category of deleting) {
      try {
        await deleteCategory(category.id, reassignTo === "none" ? null : reassignTo);
        succeeded += 1;
      } catch (error) {
        failed.push(`${category.name}: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
    await refresh();
    setWorking(false);
    setDeleting([]);
    setSelected(new Set());
    setReassignTo("none");
    if (succeeded)
      toast.success(`${succeeded} ${succeeded === 1 ? "category" : "categories"} deleted.`);
    if (failed.length) toast.error(failed.join(" · "), { duration: 10000 });
  }
  function openDelete(items: CategoryRecord[]) {
    setDeleting(items);
    setReassignTo("none");
  }

  async function quickUpdate(
    category: CategoryRecord,
    patch: { is_active?: boolean; is_featured?: boolean; archived_at?: string | null },
  ) {
    try {
      await updateCategory(category.id, patch);
      await refresh();
      toast.success(`${category.name} updated.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Category update failed.");
    }
  }

  const actions = (category: CategoryRecord) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for ${category.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to="/categories/$categoryId/edit" params={{ categoryId: category.id }}>
            <Pencil /> Edit category
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/categories/new" search={{ parent: category.id }}>
            <Plus /> Add subcategory
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => quickUpdate(category, { is_featured: !category.is_featured })}
        >
          <Star /> {category.is_featured ? "Unfeature" : "Feature"}
        </DropdownMenuItem>
        {!category.archived_at && (
          <DropdownMenuItem
            onSelect={() => quickUpdate(category, { is_active: !category.is_active })}
          >
            {category.is_active ? <EyeOff /> : <Eye />} {category.is_active ? "Hide" : "Show"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() =>
            quickUpdate(
              category,
              category.archived_at
                ? { archived_at: null, is_active: true }
                : { archived_at: new Date().toISOString(), is_active: false },
            )
          }
        >
          {category.archived_at ? <ArchiveRestore /> : <Archive />}{" "}
          {category.archived_at ? "Restore" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openDelete([category])}>
          <Trash2 /> Delete safely
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Catalog structure
          </p>
          <h1 className="font-serif text-3xl font-semibold">Categories</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Build a clear hierarchy while keeping every product assignment safe.
          </p>
        </div>
        <Button asChild>
          <Link to="/categories/new" search={{ parent: undefined }}>
            <Plus /> Add category
          </Link>
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          ["Total categories", stats.data?.total],
          ["Top-level", stats.data?.top_level],
          ["Subcategories", stats.data?.subcategories],
          ["Featured", stats.data?.featured],
          ["Visible", stats.data?.visible],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-2 font-serif text-3xl">{stats.isLoading ? "—" : (value ?? 0)}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-3">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, slug or description"
            className="pl-9"
          />
        </div>
        <Select
          value={filter}
          onValueChange={(value) => {
            setFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="top">Top-level categories</SelectItem>
            <SelectItem value="sub">Subcategories</SelectItem>
            <SelectItem value="featured">Featured</SelectItem>
            <SelectItem value="visible">Visible</SelectItem>
            <SelectItem value="hidden">Hidden</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="order">Display order</SelectItem>
            <SelectItem value="name">Alphabetical</SelectItem>
            <SelectItem value="created">Recently created</SelectItem>
            <SelectItem value="updated">Recently updated</SelectItem>
            <SelectItem value="products">Product count</SelectItem>
          </SelectContent>
        </Select>
        {(search || filter !== "all") && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            <X /> Clear
          </Button>
        )}
      </div>
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/20 bg-accent/40 p-3">
          <span className="mr-2 text-sm font-medium">{selected.size} selected</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => runBulk({ is_active: true, archived_at: null }, "Made visible")}
          >
            <Eye /> Show
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => runBulk({ is_active: false }, "Hidden")}
          >
            <EyeOff /> Hide
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => runBulk({ is_featured: true }, "Featured")}
          >
            <Star /> Feature
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => runBulk({ is_featured: false }, "Unfeatured")}
          >
            Unfeature
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              runBulk({ archived_at: new Date().toISOString(), is_active: false }, "Archived")
            }
          >
            <Archive /> Archive
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => runBulk({ archived_at: null, is_active: true }, "Restored")}
          >
            <ArchiveRestore /> Restore
          </Button>
          <div className="flex items-center gap-1">
            <Input
              aria-label="Bulk starting display order"
              type="number"
              min="0"
              value={bulkOrder}
              onChange={(e) => setBulkOrder(e.target.value)}
              className="w-20"
            />
            <Button size="sm" variant="outline" onClick={applyBulkOrder}>
              <ChevronsUpDown /> Set order
            </Button>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => openDelete(categories.filter((item) => selected.has(item.id)))}
          >
            <Trash2 /> Delete
          </Button>
        </div>
      )}
      {error ? (
        <Card>
          <CardContent className="grid justify-items-center gap-3 p-10 text-center">
            <p>Categories could not be loaded.</p>
            <Button variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[900px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select visible categories"
                      checked={allVisibleSelected}
                      onCheckedChange={() =>
                        setSelected((current) => {
                          const next = new Set(current);
                          for (const item of visible) {
                            if (allVisibleSelected) next.delete(item.id);
                            else next.add(item.id);
                          }
                          return next;
                        })
                      }
                    />
                  </TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Children</TableHead>
                  <TableHead>Products</TableHead>
                  <TableHead>Featured</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead className="hidden 2xl:table-cell">Created</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground">
                      Loading categories…
                    </TableCell>
                  </TableRow>
                ) : visible.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-40 text-center text-muted-foreground">
                      No categories match. Create your first category to begin.
                    </TableCell>
                  </TableRow>
                ) : (
                  visible.map((category) => (
                    <TableRow
                      key={category.id}
                      className={category.archived_at ? "opacity-60" : ""}
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={`Select ${category.name}`}
                          checked={selected.has(category.id)}
                          onCheckedChange={() => toggleSelected(category.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <div
                          className="flex items-center gap-2"
                          style={{ paddingLeft: `${category.depth * 20}px` }}
                        >
                          {category.child_count > 0 ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 shrink-0"
                              onClick={() => toggleExpanded(category.id)}
                              aria-label={`${expanded.has(category.id) ? "Collapse" : "Expand"} ${category.name}`}
                            >
                              {expanded.has(category.id) ? <ChevronDown /> : <ChevronRight />}
                            </Button>
                          ) : (
                            <span className="w-7 shrink-0" />
                          )}
                          <CategoryThumb category={category} expanded={expanded.has(category.id)} />
                          <div>
                            <Link
                              to="/categories/$categoryId"
                              params={{ categoryId: category.id }}
                              className="font-medium hover:underline"
                            >
                              {category.name}
                            </Link>
                            <p className="text-xs text-muted-foreground">/{category.slug}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{category.parent_name ?? "—"}</TableCell>
                      <TableCell>{category.child_count}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{category.product_count}</Badge>
                      </TableCell>
                      <TableCell>
                        {category.is_featured ? (
                          <Star className="size-4 fill-primary text-primary" />
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            category.archived_at
                              ? "secondary"
                              : category.is_active
                                ? "default"
                                : "outline"
                          }
                        >
                          {category.archived_at
                            ? "Archived"
                            : category.is_active
                              ? "Visible"
                              : "Hidden"}
                        </Badge>
                      </TableCell>
                      <TableCell>{category.sort_order}</TableCell>
                      <TableCell className="hidden text-muted-foreground 2xl:table-cell">
                        {date(category.created_at)}
                      </TableCell>
                      <TableCell>{actions(category)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <ul className="divide-y md:hidden">
            {visible.map((category) => (
              <li key={category.id} className="grid gap-3 p-4">
                <div className="flex items-start gap-3">
                  <Checkbox
                    aria-label={`Select ${category.name}`}
                    checked={selected.has(category.id)}
                    onCheckedChange={() => toggleSelected(category.id)}
                  />
                  <CategoryThumb category={category} expanded={expanded.has(category.id)} />
                  <div className="min-w-0 flex-1">
                    <Link
                      to="/categories/$categoryId"
                      params={{ categoryId: category.id }}
                      className="font-medium"
                    >
                      {category.name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {category.parent_name ?? "Top-level"} · {category.product_count} products ·{" "}
                      {category.child_count} children
                    </p>
                  </div>
                  {actions(category)}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={category.is_active && !category.archived_at ? "default" : "secondary"}
                  >
                    {category.archived_at ? "Archived" : category.is_active ? "Visible" : "Hidden"}
                  </Badge>
                  {category.is_featured && <Badge variant="outline">Featured</Badge>}
                  <span className="ml-auto text-xs text-muted-foreground">
                    Order {category.sort_order}
                  </span>
                  {category.child_count > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => toggleExpanded(category.id)}>
                      {expanded.has(category.id) ? <ArrowUp /> : <ArrowDown />} Children
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm text-muted-foreground">
            <span>
              {tree.length
                ? `${(currentPage - 1) * perPage + 1}–${Math.min(currentPage * perPage, tree.length)} of ${tree.length}`
                : "0 categories"}
            </span>
            <div className="flex items-center gap-2">
              <Select
                value={String(perPage)}
                onValueChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 / page</SelectItem>
                  <SelectItem value="25">25 / page</SelectItem>
                  <SelectItem value="50">50 / page</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Previous
              </Button>
              <span>
                {currentPage} / {pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
      <AlertDialog
        open={deleting.length > 0}
        onOpenChange={(open) => {
          if (!open && !working) setDeleting([]);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {deleting.length === 1 ? deleting[0]?.name : `${deleting.length} categories`}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Products are never deleted. Categories with subcategories will be left unchanged.
              Assigned products must be moved to another active category first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {needsReassignment && (
            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor="reassign-category">
                Reassign products to
              </label>
              <Select value={reassignTo} onValueChange={setReassignTo}>
                <SelectTrigger id="reassign-category" className="w-full">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Choose a category</SelectItem>
                  {reassignOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              disabled={working}
            >
              {working ? "Deleting…" : "Delete safely"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function CategoryThumb({
  category,
  expanded,
}: {
  category: CategoryNode | CategoryRecord;
  expanded: boolean;
}) {
  return category.image_url ? (
    <img
      src={category.image_url}
      alt=""
      className="size-10 shrink-0 rounded-lg border object-cover"
    />
  ) : (
    <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
      {expanded ? (
        <FolderOpen className="size-4" />
      ) : category.image_url === null && category.child_count === 0 ? (
        <ImageOff className="size-4" />
      ) : (
        <Folder className="size-4" />
      )}
    </div>
  );
}
