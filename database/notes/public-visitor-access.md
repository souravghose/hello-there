# Public visitor access — 2026-12-17

Applied to the owner's external project: `0011_public_read_columns`.

## Rule

A visitor may read only storefront fields from rows made public by Row Level Security. Internal costs, staff references, brand contacts, storage paths, archive state, inventory settings, review customer links and drafts are staff-only. Private administration, customer, order, discount, media, audit and settings tables have no visitor access.

## Implementation

The live project grants all table privileges to `anon` by default. Migration 0011 revokes those table-wide grants and grants only named public columns on products, variants, images, reviews, categories, brands, pages and homepage sections. It also removes visitor write privileges and all visitor privileges on private tables. No records, staff grants, policies or application screens were changed.

## Verification

- `database/tests/public_access.sql` checks the exact public column list for all eight storefront tables, no visitor writes, no private-table privileges, representative denied reads, and successful public product/page reads.
- `database/tests/run-local.sh` now enables the live project's broad default grants before the first migration, so the test reproduces the original cause. Both throwaway-database passes succeed.
- Live privilege queries confirm anonymous reads are off for internal fields and authenticated staff reads remain on.
- Live unauthenticated PostgREST checks return HTTP 200 for public product and published-page fields, and permission refusals for product cost/creator, review customer, brand contact, homepage draft and orders.

## Separate existing findings

The database linter still reports 17 older function-execution warnings and one Auth leaked-password-protection warning. They predate this migration and were not changed.
