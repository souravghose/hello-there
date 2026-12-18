-- 0009 Keep the privileged part of a stock reversal out of the public API.
-- The public function runs as the caller; the privileged step lives in a schema the
-- API does not expose and still checks the caller's role itself.
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated, service_role;

create or replace function app_private.reverse_stock_movement(_ledger_id bigint, _note text)
returns bigint
language plpgsql security definer set search_path = public as $$
declare _row public.stock_ledger;
begin
  if not public.can_manage_store() then
    raise exception 'You are not allowed to reverse stock movements.' using errcode = '42501';
  end if;
  select * into _row from public.stock_ledger where id = _ledger_id;
  if not found then
    raise exception 'That stock movement does not exist.' using errcode = '22023';
  end if;
  if _row.movement_type = 'reversal' then
    raise exception 'A reversal cannot itself be reversed. Record a new movement instead.' using errcode = '22023';
  end if;
  if exists (select 1 from public.stock_ledger where reversal_of = _ledger_id) then
    raise exception 'That stock movement has already been reversed.' using errcode = '22023';
  end if;
  return public.post_stock_movement(_row.variant_id, _row.location_id, _row.bucket, -_row.quantity,
    'reversal', 'stock_ledger', _ledger_id::text, _row.reason_code, _note, _row.unit_cost_minor, _ledger_id);
end $$;
revoke execute on function app_private.reverse_stock_movement(bigint, text) from public, anon;
grant execute on function app_private.reverse_stock_movement(bigint, text) to authenticated, service_role;

create or replace function public.reverse_stock_movement(_ledger_id bigint, _note text default null)
returns bigint
language sql security invoker set search_path = public as $$
  select app_private.reverse_stock_movement(_ledger_id, _note)
$$;
revoke execute on function public.reverse_stock_movement(bigint, text) from public, anon;
grant execute on function public.reverse_stock_movement(bigint, text) to authenticated, service_role;
