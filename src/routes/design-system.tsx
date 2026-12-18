import { createFileRoute } from "@tanstack/react-router";
import { Search, ShoppingBag } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import outerwear from "@/assets/samples/category-outerwear.asset.json";
import streetwear from "@/assets/samples/category-streetwear.asset.json";
import winterwear from "@/assets/samples/category-winterwear.asset.json";
import hoodie from "@/assets/samples/product-hoodie.asset.json";
import knit from "@/assets/samples/product-knit.asset.json";
import overcoat from "@/assets/samples/product-overcoat.asset.json";
import puffer from "@/assets/samples/product-puffer.asset.json";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterBar, FilterField } from "@/components/shared/filter-bar";
import { PageHeader, SectionHeading } from "@/components/shared/headings";
import { ProductCardSkeleton, StatSkeleton, TableSkeleton } from "@/components/shared/skeletons";
import { StatusBadge, toneForStatus } from "@/components/shared/status-badge";
import { CategoryCard } from "@/components/storefront/category-card";
import { ProductCard } from "@/components/storefront/product-card";
import { SiteHeader, siteNavLinkClass } from "@/components/storefront/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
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
import { Textarea } from "@/components/ui/textarea";
import { humanize } from "@/lib/admin/format";

export const Route = createFileRoute("/design-system")({
  head: () => ({
    meta: [
      { title: "Design system — ANDRESSCO" },
      {
        name: "description",
        content: "Colours, type and reusable components for the ANDRESSCO shop and admin.",
      },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Design system — ANDRESSCO" },
      {
        property: "og:description",
        content: "Colours, type and reusable components for the ANDRESSCO shop and admin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DesignSystem,
});

const COLOURS = [
  { name: "Deep Maroon", hex: "#4A1425", swatch: "bg-brand-maroon" },
  { name: "Burgundy", hex: "#641B35", swatch: "bg-brand-burgundy" },
  { name: "Wine Red", hex: "#8F304C", swatch: "bg-brand-wine" },
  { name: "Off-white", hex: "#F8F5F1", swatch: "bg-brand-offwhite" },
  { name: "White", hex: "#FFFFFF", swatch: "bg-card" },
  { name: "Charcoal", hex: "#171416", swatch: "bg-brand-charcoal" },
  { name: "Muted text", hex: "#777176", swatch: "bg-muted-foreground" },
];

// Sample content for review only. Nothing here is read from or saved to the store.
const SAMPLE_PRODUCTS = [
  {
    name: "Tailored Wool Overcoat",
    brand: "Outerwear",
    price: "৳18,500",
    image: overcoat.url,
    label: "New",
  },
  { name: "Heavyweight Hoodie", brand: "Streetwear", price: "৳4,850", image: hoodie.url },
  {
    name: "Cable Knit Sweater",
    brand: "Knitwear",
    price: "৳5,200",
    compareAt: "৳6,500",
    image: knit.url,
  },
  {
    name: "Cropped Puffer Jacket",
    brand: "Winterwear",
    price: "৳12,900",
    image: puffer.url,
    label: "Sold out",
    soldOut: true,
  },
];

const SAMPLE_CATEGORIES = [
  { name: "Outerwear", caption: "Coats and jackets", image: outerwear.url },
  { name: "Streetwear", caption: "Hoodies, cargos and tees", image: streetwear.url },
  { name: "Winterwear", caption: "Knits and scarves", image: winterwear.url },
];

const SAMPLE_ROWS = [
  {
    sku: "AND-OC-001",
    name: "Tailored Wool Overcoat",
    stock: 24,
    price: "৳18,500",
    status: "active",
  },
  { sku: "AND-HD-014", name: "Heavyweight Hoodie", stock: 6, price: "৳4,850", status: "low_stock" },
  { sku: "AND-KN-007", name: "Cable Knit Sweater", stock: 41, price: "৳5,200", status: "draft" },
  {
    sku: "AND-PF-003",
    name: "Cropped Puffer Jacket",
    stock: 0,
    price: "৳12,900",
    status: "out_of_stock",
  },
  { sku: "AND-SC-021", name: "Ribbed Wool Scarf", stock: 12, price: "৳2,100", status: "archived" },
];

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];

function Block({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-8 border-t border-border py-10">
      <div className="mb-6">
        <h3 className="font-heading text-base">{title}</h3>
        {note && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function DesignSystem() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [status, setStatus] = useState("all");

  const rows = SAMPLE_ROWS.filter((row) => status === "all" || row.status === status);

  return (
    <main className="min-h-screen">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-12 sm:px-8">
        <p className="eyebrow">ANDRESSCO · Phase 1</p>
        <h1 className="mt-3 font-display text-4xl leading-[1.05] sm:text-6xl">Design system</h1>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          One set of colours, type and components for the customer website and the admin. Photos,
          products and figures on this page are samples for review; nothing is read from or saved to
          the store.
        </p>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <Block id="colour" title="Colour">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
            {COLOURS.map((colour) => (
              <li key={colour.hex}>
                <div className={`h-20 border border-border ${colour.swatch}`} />
                <p className="mt-2 text-sm font-medium">{colour.name}</p>
                <p className="text-xs text-muted-foreground">{colour.hex}</p>
              </li>
            ))}
          </ul>
        </Block>

        <Block
          id="type"
          title="Typography"
          note="Bodoni Moda for shop headlines and the wordmark. Manrope for everything else, including every admin heading."
        >
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="min-w-0">
              <p className="eyebrow">Customer website</p>
              <p className="mt-3 font-display text-5xl leading-[1.05] sm:text-6xl">
                Winter, <em>tailored.</em>
              </p>
              <p className="mt-4 font-display text-2xl">The winter collection</p>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                Body copy is set in Manrope with relaxed line height and generous space around it.
              </p>
            </div>
            <div className="min-w-0">
              <p className="eyebrow">Admin</p>
              <p className="mt-3 font-heading text-2xl">Products</p>
              <p className="mt-2 font-heading text-lg">Pricing and stock</p>
              <p className="mt-2 text-sm">Table and form text, 14px.</p>
              <p className="mt-1 text-xs text-muted-foreground">Helper text and captions, 12px.</p>
            </div>
          </div>
        </Block>

        <Block id="buttons" title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Save changes</Button>
            <Button variant="secondary">Duplicate</Button>
            <Button variant="outline">Export</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="destructive">Delete</Button>
            <Button disabled>Unavailable</Button>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button variant="storefront" size="lg">
              Shop the edit
            </Button>
            <Button variant="storefront-outline" size="lg">
              View lookbook
            </Button>
          </div>
        </Block>

        <Block id="fields" title="Inputs and selectors">
          <div className="grid max-w-4xl gap-5 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="ds-name">Product name</Label>
              <Input id="ds-name" placeholder="Tailored Wool Overcoat" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ds-price">Price</Label>
              <Input id="ds-price" inputMode="decimal" aria-invalid="true" defaultValue="-20" />
              <p className="text-xs text-destructive">Enter a price of zero or more.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ds-category">Category</Label>
              <Select defaultValue="outerwear">
                <SelectTrigger id="ds-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="outerwear">Outerwear</SelectItem>
                  <SelectItem value="streetwear">Streetwear</SelectItem>
                  <SelectItem value="winterwear">Winterwear</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ds-sort">Sort</Label>
              <NativeSelect id="ds-sort" defaultValue="newest">
                <option value="newest">Newest first</option>
                <option value="price_low">Price, low to high</option>
              </NativeSelect>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="ds-description">Description</Label>
              <Textarea id="ds-description" placeholder="Fabric, fit and care." />
            </div>
          </div>
        </Block>

        <Block id="status" title="Status badges">
          <div className="flex flex-wrap gap-2">
            {["active", "draft", "archived", "low_stock", "out_of_stock", "paid", "unpaid"].map(
              (value) => (
                <StatusBadge key={value} label={humanize(value)} tone={toneForStatus(value)} />
              ),
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {ORDER_STATUSES.map((value) => (
              <StatusBadge key={value} label={humanize(value)} tone={toneForStatus(value)} />
            ))}
          </div>
        </Block>
      </div>

      <section id="storefront" className="mt-6 border-y border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-8">
          <h3 className="font-heading text-base">Customer website</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Navigation, section headings, product cards and category cards.
          </p>
        </div>
        <div className="mt-6 border-t border-border">
          <SiteHeader
            links={
              <>
                <a href="#new-arrivals" className={siteNavLinkClass}>
                  New arrivals
                </a>
                <a href="#categories" className={siteNavLinkClass}>
                  Categories
                </a>
              </>
            }
            actions={
              <>
                <Button variant="ghost" size="icon" aria-label="Search (sample)" disabled>
                  <Search aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Bag (sample)" disabled>
                  <ShoppingBag aria-hidden="true" />
                </Button>
              </>
            }
          />
        </div>
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8 lg:py-24">
          <div id="new-arrivals" className="scroll-mt-8">
            <SectionHeading
              eyebrow="New arrivals"
              title="The winter edit"
              description="Heavy wools, dense knits and quiet colour for the cold months."
            />
            <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {SAMPLE_PRODUCTS.map((product) => (
                <ProductCard
                  key={product.name}
                  name={product.name}
                  brand={product.brand}
                  price={product.price}
                  imageUrl={product.image}
                  {...(product.compareAt ? { compareAtPrice: product.compareAt } : {})}
                  {...(product.label ? { label: product.label } : {})}
                  {...(product.soldOut ? { soldOut: true } : {})}
                />
              ))}
            </div>
            <div className="mt-10 grid grid-cols-2 gap-x-4 sm:gap-x-6 lg:grid-cols-4">
              <ProductCardSkeleton />
              <ProductCardSkeleton />
            </div>
          </div>

          <div id="categories" className="mt-24 scroll-mt-8">
            <SectionHeading
              eyebrow="Shop by category"
              title="Dressed for the season"
              align="center"
            />
            <div className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-3">
              {SAMPLE_CATEGORIES.map((category) => (
                <CategoryCard
                  key={category.name}
                  name={category.name}
                  caption={category.caption}
                  imageUrl={category.image}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <div id="admin" className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-8">
        <h3 className="font-heading text-base">Admin</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Page header, filters, table, loading, empty state, confirmation and notifications.
        </p>

        <div className="mt-6 space-y-4">
          <PageHeader
            title="Products"
            description="Sample rows. The filter below works on this sample only."
            actions={
              <>
                <Button
                  variant="outline"
                  onClick={() =>
                    toast.info("Export started", { description: "Sample notification." })
                  }
                >
                  Export
                </Button>
                <Button
                  onClick={() =>
                    toast.success("Product saved", { description: "Sample notification." })
                  }
                >
                  Save product
                </Button>
              </>
            }
          />

          <FilterBar label="Sample product filters">
            <FilterField label="Status" htmlFor="ds-filter-status">
              <NativeSelect
                id="ds-filter-status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                {["active", "draft", "archived", "low_stock", "out_of_stock"].map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </NativeSelect>
            </FilterField>
          </FilterBar>

          <div className="panel overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.sku}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-muted-foreground">{row.sku}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.stock}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.price}</TableCell>
                    <TableCell>
                      <StatusBadge label={humanize(row.status)} tone={toneForStatus(row.status)} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
                        Delete
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {rows.length === 0 && (
              <EmptyState
                className="m-4"
                title="No products match this filter"
                description="Choose another status to see the sample rows again."
                action={
                  <Button variant="outline" onClick={() => setStatus("all")}>
                    Clear filter
                  </Button>
                }
              />
            )}
          </div>

          <div className="grid gap-4 pt-6 lg:grid-cols-2">
            <div className="min-w-0 space-y-3">
              <p className="eyebrow">Loading</p>
              <StatSkeleton count={2} />
              <TableSkeleton rows={3} columns={4} />
            </div>
            <div className="min-w-0 space-y-3">
              <p className="eyebrow">Empty</p>
              <EmptyState
                title="No brands yet"
                description="Brands you add appear here with their product counts."
              />
              <p className="eyebrow pt-3">Notifications</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => toast.success("Changes saved")}>
                  Success
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    toast.error("Could not save", { description: "Check the highlighted fields." })
                  }
                >
                  Error
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toast.warning("Stock is running low")}
                >
                  Warning
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete this product?"
        description="This is a sample. On real pages the dialog states exactly what will be removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setConfirmOpen(false);
          toast.success("Sample only — nothing was deleted");
        }}
      />
    </main>
  );
}
