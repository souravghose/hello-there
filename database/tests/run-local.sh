#!/usr/bin/env bash
# Runs every migration and SQL test on a throwaway local PostgreSQL. Never touches the live project.
# Usage (from the project root): nix shell nixpkgs#postgresql_16 -c bash database/tests/run-local.sh
set -e
RUN="setpriv --reuid=65534 --regid=65534 --clear-groups"
P="psql -h /tmp/pgtest -p 55432 -U postgres -v ON_ERROR_STOP=1 -q"
OLD_MIGRATIONS="0003_protect_store_settings 0004_advanced_products 0005_advanced_categories 0006_advanced_brands 0007_brand_delete_invoker"
OLD_TESTS="permissions public_access products categories brands"
# The live project grants everything on new public objects to anon and authenticated by default.
# Reproduced from migration 0008 onwards so inventory is tested under the same conditions.
LIVE_DEFAULTS="alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;"

start_db() {
  $RUN pg_ctl -D /tmp/pgtest/data -m fast -w stop >/dev/null 2>&1 || true
  rm -rf /tmp/pgtest && mkdir -p /tmp/pgtest && chown 65534:65534 /tmp/pgtest
  $RUN initdb -D /tmp/pgtest/data -U postgres -A trust >/tmp/pgtest/init.log 2>&1
  $RUN pg_ctl -D /tmp/pgtest/data -o "-p 55432 -k /tmp/pgtest -c listen_addresses='' -c max_connections=120" -l /tmp/pgtest/pg.log -w start >/dev/null
  cat > /tmp/pgtest/stubs.sql <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on storage.objects to authenticated;
insert into auth.users (id,email) values
 ('00000000-0000-0000-0000-00000000000a','owner@test.dev'),
 ('00000000-0000-0000-0000-00000000000b','editor@test.dev'),
 ('00000000-0000-0000-0000-00000000000c','orders@test.dev'),
 ('00000000-0000-0000-0000-00000000000d','stranger@test.dev');
SQL
  $P -f /tmp/pgtest/stubs.sql
  $P -c "$LIVE_DEFAULTS"
  $P -f database/0001_andressco_core.sql
  sed "s/you@example.com/OWNER@test.dev/" database/0002_first_super_admin.sql | $P -f -
  for m in $OLD_MIGRATIONS; do $P -f "database/$m.sql"; done
}
trap '$RUN pg_ctl -D /tmp/pgtest/data -m fast -w stop >/dev/null 2>&1 || true' EXIT

echo "== Pass A: all migrations, then every test =="
start_db
$P -c "$LIVE_DEFAULTS"
$P -f database/0008_inventory_foundation.sql
$P -f database/0009_reversal_private_schema.sql
$P -f database/0010_inventory_exact_privileges.sql
$P -f database/0011_public_read_columns.sql
for t in $OLD_TESTS; do $P -f "database/tests/$t.sql"; done
$P -f database/seed/inventory_foundation.sql
$P -f database/tests/inventory_foundation.sql

echo "== Pass B: stock created before 0008 gets opening balances =="
start_db
$P -f database/0011_public_read_columns.sql
for t in $OLD_TESTS; do $P -f "database/tests/$t.sql"; done
$P -c "reset role"
$P -c "$LIVE_DEFAULTS"
$P -f database/0008_inventory_foundation.sql
$P -f database/0009_reversal_private_schema.sql
$P -f database/0010_inventory_exact_privileges.sql
$P <<'SQL'
select tst.expect((select count(*) from product_variants where stock_quantity > 0) > 0, 'pass B has stock that existed before the migration');
select tst.expect((select count(*) from stock_ledger where movement_type = 'opening') = (select count(*) from product_variants where stock_quantity > 0), 'every stocked variant received one opening ledger row');
select tst.expect((select count(*) from stock_integrity_issues()) = 0, 'opening balances: ledger totals equal stock balances');
select tst.expect(not exists (select 1 from product_variants v where v.stock_quantity <> coalesce((select sum(on_hand) from stock_balances b where b.variant_id = v.id), 0)), 'opening balances: variant totals unchanged by the migration');
SQL
echo "ALL DATABASE CHECKS PASSED"
