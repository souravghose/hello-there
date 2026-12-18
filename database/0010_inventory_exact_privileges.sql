-- 0010 The live project grants every privilege on new public tables to anon and authenticated
-- by default, leaving Row Level Security as the only barrier. Inventory tables get exact
-- privileges instead, so the privilege layer and Row Level Security both have to agree.
revoke all on public.stock_locations, public.stock_balances, public.stock_ledger, public.api_clients,
  public.api_idempotency_keys, public.stock_location_summary from public, anon, authenticated;
revoke all on public.stock_balances, public.stock_ledger from service_role;
revoke all on sequence public.stock_ledger_id_seq from public, anon, authenticated;

grant select, insert, update on public.stock_locations to authenticated;
grant select on public.stock_balances, public.stock_ledger, public.stock_location_summary to authenticated;
grant select on public.stock_balances, public.stock_ledger to service_role;
grant select (id, name, key_prefix, scopes, is_active, last_used_at, created_by, created_at, revoked_at),
  insert (name, key_prefix, key_hash, scopes, created_by),
  update (is_active, revoked_at) on public.api_clients to authenticated;

revoke execute on function public.guard_stock_ledger(), public.guard_stock_location() from public, anon, authenticated;
revoke execute on function public.post_stock_movement(uuid, uuid, text, integer, text, text, text, text,
  text, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
revoke execute on function public.reverse_stock_movement(bigint, text), public.create_api_client(text, text[]),
  public.revoke_api_client(uuid), public.stock_integrity_issues(), public.adjust_stock(uuid, integer, text, text)
  from public, anon;
