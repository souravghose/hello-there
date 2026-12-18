# Inventory Phase 1 — foundation (2026-12-17)

Applied to the live project: `0008_inventory_foundation`, `0009_reversal_private_schema`, `0010_inventory_exact_privileges`.

## What exists
- `stock_locations` (one starting location, MAIN / "Main Warehouse", renameable; never deleted).
- `stock_balances` per variant and location: on_hand, reserved, incoming, quarantine, in_transit. `reserved <= on_hand` and nothing below zero are table constraints.
- `stock_ledger`: append-only. Update, delete and truncate are refused by trigger for every role. Corrections use `reverse_stock_movement`.
- `post_stock_movement`: the single writer. One conditional UPDATE on the balance plus the ledger INSERT in the same transaction. Not executable by anon or authenticated.
- `adjust_stock` and the new-variant trigger now post through the ledger at the default location; `product_variants.stock_quantity` stays the total on hand across locations.
- `api_clients` (SHA-256 fingerprint only) and `api_idempotency_keys` for the Phase 3 API.
- `stock_integrity_issues()` lists any balance that differs from its ledger total.

## Roles (no new roles)
super_admin = Owner, admin = Inventory Manager, editor = Warehouse Staff, order_manager = Viewer.

## Tests
`nix shell nixpkgs#postgresql_16 -c bash database/tests/run-local.sh` on a throwaway database. Seed data: `database/seed/inventory_foundation.sql` (throwaway only, never the live store).

## Known limits
- Reservations, the outside API and the 50-buyer concurrency test are Phase 3; the reserved bucket is only exercised through the internal writer so far.
- "Show the affected orders" on a blocked change needs the reservations table (Phase 3); today the message gives the counts.
- Adjustment approval limits arrive in Phase 5.
- Products that have ever held stock can no longer be deleted (ledger rows are permanent). Phase 2 replaces delete with archive.
- API key creation and revocation are recorded on the key row, not in `audit_logs`.
- The live project grants all privileges on new public tables to anon and authenticated by default. Inventory tables are locked down in 0010. Older tables still rely on Row Level Security alone, so visitors can read `products.cost_price`, `products.created_by` and `product_reviews.customer_id` on published rows. Waiting on the owner's decision.
- The throwaway database reproduces those defaults only from 0008 onwards; older tests still assume explicit grants.
