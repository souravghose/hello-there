import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  Boxes,
  Check,
  Copy,
  KeyRound,
  Lock,
  MapPin,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Warehouse,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { InventoryProduct } from "@/components/admin/inventory-product";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/admin/format";
import {
  API_SCOPES,
  apiClientInputSchema,
  apiClientsQuery,
  createApiClient,
  emptyLocation,
  inventoryCapabilities,
  inventoryProductsQuery,
  INVENTORY_PAGE_SIZE,
  availableUnits,
  locationInputSchema,
  revokeApiClient,
  saveLocation,
  stockIntegrityQuery,
  stockLocationsQuery,
  type ApiClient,
  type LocationInput,
  type StockLocation,
} from "@/lib/admin/inventory";
import { storeBasicsQuery } from "@/lib/admin/queries";

export const Route = createFileRoute("/_authenticated/inventory")({
  validateSearch: z.object({ page: z.number().int().default(1).catch(1) }),
  loaderDeps: ({ search }) => ({ page: Math.max(1, search.page) }),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(stockLocationsQuery()),
      context.queryClient.ensureQueryData(stockIntegrityQuery()),
      context.queryClient.ensureQueryData(storeBasicsQuery),
      context.queryClient.ensureQueryData(inventoryProductsQuery(deps.page)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Inventory — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Stock locations, live stock totals and connection keys for ANDRESSCO inventory.",
      },
      { property: "og:title", content: "Inventory — ANDRESSCO Admin" },
      {
        property: "og:description",
        content: "Stock locations and totals for the ANDRESSCO admin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: InventoryPage,
  errorComponent: InventoryError,
  notFoundComponent: () => (
    <p className="text-sm text-muted-foreground">This admin page is unavailable.</p>
  ),
});

function InventoryError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="panel mx-auto max-w-lg rounded-lg p-6 text-center">
      <h2 className="font-heading text-xl">Inventory could not be loaded</h2>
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

const number = (value: number) => value.toLocaleString("en-BD");

function InventoryPage() {
  const { page: rawPage } = Route.useSearch();
  const page = Math.max(1, rawPage);
  const navigate = Route.useNavigate();
  const { data: inventory } = useSuspenseQuery(inventoryProductsQuery(page));
  const { admin } = Route.useRouteContext();
  const caps = inventoryCapabilities(admin.role);
  const queryClient = useQueryClient();
  const { data: locations } = useSuspenseQuery(stockLocationsQuery());
  const { data: integrityIssues } = useSuspenseQuery(stockIntegrityQuery());
  const { data: store } = useSuspenseQuery(storeBasicsQuery);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<LocationInput>(emptyLocation);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const totals = locations.reduce(
    (sum, location) => ({
      on_hand: sum.on_hand + location.on_hand,
      reserved: sum.reserved + location.reserved,
      available: sum.available + location.available,
      incoming: sum.incoming + location.incoming,
      quarantine: sum.quarantine + location.quarantine,
    }),
    { on_hand: 0, reserved: 0, available: 0, incoming: 0, quarantine: 0 },
  );
  const activeCount = locations.filter((location) => location.is_active).length;

  const statCards = [
    {
      label: "Active locations",
      value: number(activeCount),
      hint: `${locations.length} in total`,
      icon: MapPin,
    },
    {
      label: "On hand",
      value: number(totals.on_hand),
      hint: "Physically in stock",
      icon: Boxes,
    },
    { label: "Reserved", value: number(totals.reserved), hint: "Held for orders", icon: Lock },
    {
      label: "Available",
      value: number(totals.available),
      hint: "On hand − reserved",
      icon: Check,
    },
    {
      label: "Quarantine",
      value: number(totals.quarantine),
      hint: "Not part of on hand",
      icon: ShieldAlert,
    },
    {
      label: "Ledger check",
      value: integrityIssues === 0 ? "Balanced" : `${number(integrityIssues)} to review`,
      hint: "Balances = ledger",
      icon: ShieldCheck,
    },
  ];

  function startEdit(location: StockLocation) {
    setEditingId(location.id);
    setErrors({});
    setForm({
      code: location.code,
      name: location.name,
      sort_order: location.sort_order,
      is_active: location.is_active,
      is_default: location.is_default,
    });
  }

  function resetForm() {
    setEditingId(null);
    setErrors({});
    setForm(emptyLocation);
  }

  async function submitLocation(event: FormEvent) {
    event.preventDefault();
    const parsed = locationInputSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await saveLocation(editingId, form);
      await queryClient.invalidateQueries({ queryKey: ["admin", "stock-locations"] });
      toast.success(editingId ? "Location updated." : "Location added.");
      resetForm();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The location could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Stock control
          </p>
          <h2 className="mt-1 font-heading text-2xl">
            Inventory<span className="text-primary">.</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Where stock is kept and how much each location holds. Every figure comes from the
            permanent stock ledger.
          </p>
        </div>
        <Badge variant="outline" className="w-fit shrink-0">
          Your inventory access: {caps.label}
        </Badge>
      </section>

      <section
        aria-label="Inventory totals"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
      >
        {statCards.map((stat) => (
          <div key={stat.label} className="panel rounded-lg p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <stat.icon className="size-4" />
              </span>
            </div>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{stat.value}</p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground">{stat.hint}</p>
          </div>
        ))}
      </section>

      <section aria-label="Product inventory" className="panel min-w-0 rounded-lg p-4 sm:p-5">
        <h3 className="font-heading text-lg">Product inventory</h3>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          Stock by SKU across all locations. Product images come from your primary catalog image.
        </p>
        <Table className="min-w-[1350px]" aria-label="Product inventory table">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[280px]">Product image & name</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Color</TableHead>
              <TableHead>Size</TableHead>
              <TableHead className="text-right">Current stock</TableHead>
              <TableHead className="text-right">Available stock</TableHead>
              <TableHead className="text-right">Low stock threshold</TableHead>
              <TableHead>Stock status</TableHead>
              <TableHead>Last updated</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {inventory.rows.map((variant) => (
              <TableRow key={variant.id}>
                <TableCell>
                  <InventoryProduct
                    name={variant.product?.name ?? "Product unavailable"}
                    imageUrl={variant.product?.image_url ?? null}
                    imageAlt={variant.product?.image_alt ?? null}
                  />
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs">{variant.sku}</TableCell>
                <TableCell>{variant.product?.category_name ?? "—"}</TableCell>
                <TableCell>{variant.color ?? "—"}</TableCell>
                <TableCell>{variant.size ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {variant.track_inventory ? number(variant.stock_quantity) : "Not tracked"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {variant.track_inventory
                    ? number(availableUnits(variant.stock_quantity, variant.reserved))
                    : "Not tracked"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {variant.track_inventory ? number(variant.low_stock_threshold) : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="whitespace-nowrap">
                    {!variant.is_active
                      ? "Inactive"
                      : !variant.track_inventory
                        ? "Not tracked"
                        : variant.stock_quantity === 0
                          ? "Out of stock"
                          : variant.stock_quantity <= variant.low_stock_threshold
                            ? "Low stock"
                            : "In stock"}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {formatDateTime(variant.updated_at, store.timezone)}
                </TableCell>
                <TableCell>
                  {variant.product && (
                    <Button asChild variant="outline" size="sm">
                      <Link
                        to="/products/$productId"
                        params={{ productId: variant.product_id }}
                        aria-label={`View ${variant.sku}`}
                      >
                        View
                      </Link>
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {inventory.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">
                  No inventory items on this page.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {number(inventory.total)} variants · Page {page} of{" "}
            {Math.max(1, Math.ceil(inventory.total / INVENTORY_PAGE_SIZE))}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => void navigate({ search: { page: page - 1 } })}
            >
              Previous inventory page
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page * INVENTORY_PAGE_SIZE >= inventory.total}
              onClick={() => void navigate({ search: { page: page + 1 } })}
            >
              Next inventory page
            </Button>
          </div>
        </div>
      </section>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel min-w-0 rounded-lg p-4 sm:p-5" aria-label="Stock locations">
          <div className="flex items-center gap-2">
            <Warehouse className="size-4 text-primary" aria-hidden="true" />
            <h3 className="font-heading text-lg">Stock locations</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Available = on hand − reserved. Quarantine, incoming and in-transit units are counted
            separately and are not part of on hand.
          </p>
          <div className="mt-4 overflow-x-auto">
            <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Location</TableHead>
                  <TableHead className="text-right">SKUs</TableHead>
                  <TableHead className="text-right">On hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right">Incoming</TableHead>
                  <TableHead className="text-right">Quarantine</TableHead>
                  <TableHead className="text-right">In transit</TableHead>
                  {caps.manageLocations && <TableHead className="w-12" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.map((location) => (
                  <TableRow key={location.id} data-testid={`location-${location.code}`}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{location.name}</span>
                        {location.is_default && <Badge variant="brand">Default</Badge>}
                        {!location.is_active && <Badge variant="neutral">Off</Badge>}
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {location.code}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.sku_count)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.on_hand)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.reserved)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {number(location.available)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.incoming)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.quarantine)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {number(location.in_transit)}
                    </TableCell>
                    {caps.manageLocations && (
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${location.name}`}
                          onClick={() => startEdit(location)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {locations.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">No stock locations exist yet.</p>
          )}
        </section>

        {caps.manageLocations ? (
          <form
            onSubmit={(event) => void submitLocation(event)}
            className="panel grid content-start gap-4 rounded-lg p-4 sm:p-5"
            aria-label={editingId ? "Edit location" : "Add location"}
            noValidate
          >
            <h3 className="font-heading text-lg">{editingId ? "Edit location" : "Add location"}</h3>
            <div className="grid gap-1.5">
              <Label htmlFor="location-name">Name</Label>
              <Input
                id="location-name"
                value={form.name}
                maxLength={80}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                aria-invalid={Boolean(errors["name"])}
              />
              {errors["name"] && <p className="text-xs text-destructive">{errors["name"]}</p>}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="location-code">Code</Label>
                <Input
                  id="location-code"
                  value={form.code}
                  maxLength={12}
                  className="font-mono uppercase"
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  aria-invalid={Boolean(errors["code"])}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="location-order">Order</Label>
                <Input
                  id="location-order"
                  type="number"
                  min={0}
                  step={1}
                  value={Number.isNaN(form.sort_order) ? "" : form.sort_order}
                  onChange={(event) => setForm({ ...form, sort_order: event.target.valueAsNumber })}
                  aria-invalid={Boolean(errors["sort_order"])}
                />
              </div>
              {(errors["code"] ?? errors["sort_order"]) && (
                <p className="col-span-2 text-xs text-destructive">
                  {errors["code"] ?? errors["sort_order"]}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="location-active">Active</Label>
              <Switch
                id="location-active"
                checked={form.is_active}
                onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
              />
            </div>
            {errors["is_active"] && (
              <p className="text-xs text-destructive">{errors["is_active"]}</p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="location-default">Default location</Label>
                <p className="text-[11px] text-muted-foreground">
                  New product stock and quick adjustments land here.
                </p>
              </div>
              <Switch
                id="location-default"
                checked={form.is_default}
                onCheckedChange={(checked) => setForm({ ...form, is_default: checked })}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Locations are never deleted. Switch one off once it holds no stock.
            </p>
            <div className="flex justify-end gap-2">
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm} disabled={saving}>
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editingId ? "Save location" : "Add location"}
              </Button>
            </div>
          </form>
        ) : (
          <aside className="panel h-fit rounded-lg p-4 text-sm text-muted-foreground sm:p-5">
            <h3 className="font-heading text-lg text-foreground">View only</h3>
            <p className="mt-1">
              {caps.moveStock
                ? "You can move stock, but only the Owner or an Inventory Manager can add or change locations."
                : "You can look at inventory but cannot change anything."}
            </p>
          </aside>
        )}
      </div>

      {caps.viewApiKeys && (
        <ApiKeysSection canManage={caps.manageApiKeys} timeZone={store.timezone} />
      )}
    </div>
  );
}

function ApiKeysSection({ canManage, timeZone }: { canManage: boolean; timeZone: string }) {
  const queryClient = useQueryClient();
  const clients = useQuery(apiClientsQuery());
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [issuedKey, setIssuedKey] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiClient | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = apiClientInputSchema.safeParse({ name, scopes });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setFormError(null);
    setCreating(true);
    try {
      setIssuedKey(await createApiClient({ name, scopes }));
      setName("");
      setScopes([]);
      await queryClient.invalidateQueries({ queryKey: ["admin", "api-clients"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The key could not be created.");
    } finally {
      setCreating(false);
    }
  }

  async function confirmRevoke() {
    if (!revoking) return;
    try {
      await revokeApiClient(revoking.id);
      await queryClient.invalidateQueries({ queryKey: ["admin", "api-clients"] });
      toast.success(`${revoking.name} can no longer connect.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The key could not be revoked.");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <section className="panel rounded-lg p-4 sm:p-5" aria-label="Connection keys">
      <div className="flex items-center gap-2">
        <KeyRound className="size-4 text-primary" aria-hidden="true" />
        <h3 className="font-heading text-lg">Connection keys</h3>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Keys let your storefront and order system talk to inventory. Only a fingerprint of each key
        is stored, so a key is shown once when it is created. Keys start working when the stock
        connection is switched on in Phase 3.
      </p>

      {issuedKey && (
        <div role="status" className="mt-4 rounded-md border border-primary/40 bg-primary/5 p-4">
          <p className="text-sm font-semibold">Copy this key now. It will not be shown again.</p>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <code className="min-w-0 break-all rounded-lg bg-card px-3 py-2 font-mono text-xs">
              {issuedKey}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(issuedKey).then(
                  () => toast.success("Key copied."),
                  () => toast.error("Copy failed. Select the key and copy it by hand."),
                );
              }}
            >
              <Copy className="size-4" /> Copy
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setIssuedKey(null)}
          >
            I have saved it
          </Button>
        </div>
      )}

      <div className="mt-4 grid gap-5 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 overflow-x-auto">
          {clients.isPending ? (
            <p className="text-sm text-muted-foreground">Loading keys…</p>
          ) : clients.isError ? (
            <p className="text-sm text-destructive">
              Keys could not be loaded. {clients.error.message}
            </p>
          ) : clients.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No connection keys have been created.</p>
          ) : (
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow>
                  <TableHead>System</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage && <TableHead className="w-24" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {clients.data.map((client) => (
                  <TableRow key={client.id}>
                    <TableCell>
                      <span className="font-semibold">{client.name}</span>
                      <span className="block font-mono text-xs text-muted-foreground">
                        {client.key_prefix}…
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      {client.scopes
                        .map(
                          (scope) =>
                            API_SCOPES.find((known) => known.value === scope)?.label ?? scope,
                        )
                        .join(", ")}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(client.created_at, timeZone)}
                    </TableCell>
                    <TableCell>
                      {client.is_active ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="neutral">Revoked</Badge>
                      )}
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        {client.is_active && (
                          <Button variant="outline" size="sm" onClick={() => setRevoking(client)}>
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {canManage ? (
          <form
            onSubmit={(event) => void submit(event)}
            className="grid content-start gap-3 rounded-md border p-4"
            aria-label="Create connection key"
            noValidate
          >
            <div className="grid gap-1.5">
              <Label htmlFor="api-client-name">Connected system</Label>
              <Input
                id="api-client-name"
                value={name}
                maxLength={80}
                placeholder="e.g. Storefront"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Permissions</legend>
              {API_SCOPES.map((scope) => (
                <label key={scope.value} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={scopes.includes(scope.value)}
                    onCheckedChange={(checked) =>
                      setScopes((current) =>
                        checked === true
                          ? [...current, scope.value]
                          : current.filter((value) => value !== scope.value),
                      )
                    }
                  />
                  {scope.label}
                </label>
              ))}
            </fieldset>
            {formError && <p className="text-xs text-destructive">{formError}</p>}
            <Button type="submit" disabled={creating} className="justify-self-end">
              {creating ? "Creating…" : "Create key"}
            </Button>
          </form>
        ) : (
          <p className="h-fit rounded-md border p-4 text-sm text-muted-foreground">
            Only the Owner can create or revoke connection keys.
          </p>
        )}
      </div>

      <AlertDialog open={Boolean(revoking)} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this key?</AlertDialogTitle>
            <AlertDialogDescription>
              {revoking?.name} will stop being able to connect straight away. This cannot be undone;
              you would need to create a new key.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep key</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRevoke()}>Revoke key</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
