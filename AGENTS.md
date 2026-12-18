<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- **External backend.** Use only the user's existing external Supabase project for application data, Auth, and Storage; never enable Lovable Cloud or create a replacement backend. This is an explicit non-negotiable product requirement.
- **Supabase client.** Browser code gets the client only from `getSupabase()` in `src/integrations/external-supabase/client.ts`; URL and publishable key live in `config.ts` (env override `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`). Why: one connection point to the owner's project, and the session-holding client must never be created during server rendering.
- **Schema changes.** Inspect the connected external project first, then apply schema changes with the connected Supabase migration tool; keep a numbered copy in `database/`. Why: the external project now supports inspected, approved migrations while remaining the only backend.

- **Authorization.** All admin data is read and written from the browser through `getSupabase()`, and Row Level Security in the owner's database is the enforcement point; the `_authenticated` gate and `src/lib/admin/access.ts` only decide what the interface shows. Why: no elevated credential may reach the browser, so app code alone cannot protect data. Keep the role lists in `access.ts` in step with the `can_manage_*` functions in `database/`.
- **Migrations.** Numbered SQL files in `database/`, one transaction each, non-destructive, with explicit grants and RLS for every new table; extend the SQL tests and run them on throwaway local PostgreSQL before delivery. Why: the numbered copy documents what was applied and the live project must not be used as a test database.
- **Products.** Save product details, variants and image records through `save_product`; query the list through `admin_product_catalog`. Why: one atomic validated write path and one aggregated read path keep inventory, pricing and list figures consistent.
- **Categories.** Save through `save_category`, read the staff list through `admin_category_catalog`, and delete through `delete_category` with explicit product reassignment. Why: one validated hierarchy, live counts, and transactional deletion preserve product records and prevent circular parents.
- **Brands.** Save through `save_brand`, read staff totals through `admin_brand_catalog` and `brand_stats`, and delete through `delete_brand` with explicit product reassignment. Why: one validated identity record and transactional deletion preserve product assignments.
- **Admin sections.** A sidebar entry gets its `to` in `ADMIN_SECTIONS` only when its pages exist; unbuilt sections stay listed as non-clickable. Why: the brief forbids controls that do nothing.
- **Stock.** Every stock change goes through `post_stock_movement` (internal, via functions such as `adjust_stock`), which updates `stock_balances` and inserts the `stock_ledger` row in one transaction; `product_variants.stock_quantity` is the mirrored on-hand total. Never write balances, the ledger or the mirror directly; correct with `reverse_stock_movement`. Why: the ledger is append-only and must always equal the balances.
- **New tables.** Start each migration for a new table with `revoke all ... from public, anon, authenticated`, then grant exactly what the policies allow. Why: the live project grants every privilege on new public objects by default, so explicit grants alone do not restrict anything.
- **Public reads.** Anonymous catalog and content access uses the explicit column allowlists in `database/0011_public_read_columns.sql`; never grant table-wide anonymous SELECT, and keep private tables without anonymous privileges. Why: Row Level Security filters rows but does not hide sensitive columns in rows a visitor can see.
- **Inventory roles.** No new roles: super_admin = Owner, admin = Inventory Manager, editor = Warehouse Staff, order_manager = Viewer; keep `inventoryCapabilities` in `src/lib/admin/inventory.ts` in step with the database checks. Why: the owner chose to map inventory roles onto the existing ones.
- **Orders.** Read through `src/lib/admin/orders.ts` with paged RLS-protected browser queries; documents use historical item/price/address snapshots, never current catalog values. Lifecycle and stock/payment mutations require approved database operations before controls are enabled, because existing order updates do not enforce those business rules.
- **Design system.** Tokens and surface utilities live in `src/styles.css`; build pages from `src/components/ui`, `shared` and `storefront`, never per-page restyling. `font-heading` for admin, `font-display` for storefront headlines and the wordmark; no glass, decorative gradients or radii above `rounded-lg`. `/design-system` shows sample content only. Why: one consistent look across shop and admin.
