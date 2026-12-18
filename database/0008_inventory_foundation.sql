-- 0008 Inventory foundation: stock locations, per-location balances, an append-only ledger,
-- one function that every stock change passes through, and keys for outside systems.
-- Roles (owner's choice, 2026-12-17): super_admin = Owner, admin = Inventory Manager,
-- editor = Warehouse Staff, order_manager = Viewer. No new roles are created.
--   is_staff()            -> may look at inventory (all four)
--   can_manage_catalog()  -> may move stock (Owner, Inventory Manager, Warehouse Staff)
--   can_manage_store()    -> may manage locations and reverse movements (Owner, Inventory Manager)
--   is_super_admin()      -> may issue and revoke API keys (Owner)

-- ---------------------------------------------------------------------------
-- 1. Stock locations (never deleted, only switched off)
-- ---------------------------------------------------------------------------
create table public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,11}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  is_active boolean not null default true,
  is_default boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_locations_default_is_active check (is_active or not is_default)
);
create unique index stock_locations_one_default_idx on public.stock_locations (is_default) where is_default;
create unique index stock_locations_name_idx on public.stock_locations (lower(btrim(name)));

grant select, insert, update on public.stock_locations to authenticated;
grant all on public.stock_locations to service_role;
alter table public.stock_locations enable row level security;
create policy "Staff read stock locations" on public.stock_locations
  for select to authenticated using (public.is_staff());
create policy "Inventory managers add stock locations" on public.stock_locations
  for insert to authenticated with check (public.can_manage_store());
create policy "Inventory managers update stock locations" on public.stock_locations
  for update to authenticated using (public.can_manage_store()) with check (public.can_manage_store());

-- ---------------------------------------------------------------------------
-- 2. Balances per variant and location. available = on_hand - reserved, never negative.
--    Quarantine, incoming and in-transit are separate from on_hand.
-- ---------------------------------------------------------------------------
create table public.stock_balances (
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  location_id uuid not null references public.stock_locations(id) on delete restrict,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  incoming integer not null default 0 check (incoming >= 0),
  quarantine integer not null default 0 check (quarantine >= 0),
  in_transit integer not null default 0 check (in_transit >= 0),
  updated_at timestamptz not null default now(),
  primary key (variant_id, location_id),
  constraint stock_balances_reserved_within_on_hand check (reserved <= on_hand)
);
create index stock_balances_location_idx on public.stock_balances (location_id);

-- No write privilege for anyone signed in: balances change only inside post_stock_movement().
grant select on public.stock_balances to authenticated;
grant select on public.stock_balances to service_role;
alter table public.stock_balances enable row level security;
create policy "Staff read stock balances" on public.stock_balances
  for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 3. Append-only ledger. Rows are never updated or deleted; mistakes are reversed.
-- ---------------------------------------------------------------------------
create table public.stock_ledger (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  location_id uuid not null references public.stock_locations(id) on delete restrict,
  bucket text not null check (bucket in ('on_hand','reserved','incoming','quarantine','in_transit')),
  movement_type text not null check (movement_type in (
    'opening','initial','restock','adjustment','correction','damage','return','receipt','shipment',
    'reservation','release','expiry','transfer_out','transfer_in','quarantine','write_off','count',
    'purchase_order','reversal')),
  quantity integer not null check (quantity <> 0),
  balance_after integer not null check (balance_after >= 0),
  unit_cost_minor bigint check (unit_cost_minor is null or unit_cost_minor >= 0),
  reference_type text,
  reference_id text,
  reason_code text,
  note text,
  reversal_of bigint unique references public.stock_ledger(id) on delete restrict,
  idempotency_key text unique,
  actor_id uuid,
  api_client_id uuid,
  created_at timestamptz not null default now()
);
create index stock_ledger_variant_idx on public.stock_ledger (variant_id, created_at desc);
create index stock_ledger_location_idx on public.stock_ledger (location_id, created_at desc);
create index stock_ledger_reference_idx on public.stock_ledger (reference_type, reference_id);

grant select on public.stock_ledger to authenticated;
grant select on public.stock_ledger to service_role;
alter table public.stock_ledger enable row level security;
create policy "Staff read the stock ledger" on public.stock_ledger
  for select to authenticated using (public.is_staff());

create or replace function public.guard_stock_ledger() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Stock ledger rows can never be changed or removed. Record a reversal instead.'
    using errcode = '42501';
end $$;
create trigger stock_ledger_append_only before update or delete on public.stock_ledger
  for each row execute function public.guard_stock_ledger();
create trigger stock_ledger_no_truncate before truncate on public.stock_ledger
  for each statement execute function public.guard_stock_ledger();

-- ---------------------------------------------------------------------------
-- 4. The single writer. Balance update and ledger row happen in one transaction, and the
--    balance update is one conditional statement, so two people can never take the same unit.
--    Not callable from the app: only other database functions use it.
-- ---------------------------------------------------------------------------
create or replace function public.post_stock_movement(
  _variant_id uuid, _location_id uuid, _bucket text, _quantity integer, _movement_type text,
  _reference_type text default null, _reference_id text default null, _reason_code text default null,
  _note text default null, _unit_cost_minor bigint default null, _reversal_of bigint default null,
  _idempotency_key text default null, _api_client_id uuid default null, _sync_variant boolean default true
) returns bigint
language plpgsql security definer set search_path = public as $$
declare _row public.stock_balances; _after integer; _ledger_id bigint;
begin
  if _quantity is null or _quantity = 0 then
    raise exception 'The stock change must not be zero.' using errcode = '22023';
  end if;
  if _bucket is null or _bucket not in ('on_hand','reserved','incoming','quarantine','in_transit') then
    raise exception 'Unknown stock bucket.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.stock_locations where id = _location_id) then
    raise exception 'Unknown stock location.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.product_variants where id = _variant_id) then
    raise exception 'Stock was not changed: the item does not exist.' using errcode = '23514';
  end if;

  insert into public.stock_balances (variant_id, location_id) values (_variant_id, _location_id)
  on conflict (variant_id, location_id) do nothing;

  update public.stock_balances set
    on_hand = on_hand + case when _bucket = 'on_hand' then _quantity else 0 end,
    reserved = reserved + case when _bucket = 'reserved' then _quantity else 0 end,
    incoming = incoming + case when _bucket = 'incoming' then _quantity else 0 end,
    quarantine = quarantine + case when _bucket = 'quarantine' then _quantity else 0 end,
    in_transit = in_transit + case when _bucket = 'in_transit' then _quantity else 0 end,
    updated_at = now()
  where variant_id = _variant_id and location_id = _location_id
    and case _bucket
          when 'on_hand' then on_hand + _quantity >= reserved
          when 'reserved' then reserved + _quantity between 0 and on_hand
          when 'incoming' then incoming + _quantity >= 0
          when 'quarantine' then quarantine + _quantity >= 0
          else in_transit + _quantity >= 0
        end
  returning * into _row;

  if not found then
    select * into _row from public.stock_balances
     where variant_id = _variant_id and location_id = _location_id;
    if _bucket = 'on_hand' and _row.on_hand + _quantity >= 0 then
      raise exception 'Blocked: this change would leave % on hand while % are reserved for orders.',
        _row.on_hand + _quantity, _row.reserved using errcode = '23514';
    elsif _bucket = 'reserved' and _quantity > 0 then
      raise exception 'Not enough available stock: % available, % requested.',
        _row.on_hand - _row.reserved, _quantity using errcode = '23514';
    else
      raise exception 'Stock was not changed: stock would go below zero.' using errcode = '23514';
    end if;
  end if;

  _after := case _bucket when 'on_hand' then _row.on_hand when 'reserved' then _row.reserved
              when 'incoming' then _row.incoming when 'quarantine' then _row.quarantine
              else _row.in_transit end;

  insert into public.stock_ledger (variant_id, location_id, bucket, movement_type, quantity,
    balance_after, unit_cost_minor, reference_type, reference_id, reason_code, note, reversal_of,
    idempotency_key, actor_id, api_client_id)
  values (_variant_id, _location_id, _bucket, _movement_type, _quantity, _after, _unit_cost_minor,
    _reference_type, _reference_id, _reason_code, nullif(btrim(_note), ''), _reversal_of,
    _idempotency_key, auth.uid(), _api_client_id)
  returning id into _ledger_id;

  -- product_variants.stock_quantity stays the total on hand across all locations.
  if _bucket = 'on_hand' and _sync_variant then
    perform set_config('andressco.stock_change', '1', true);
    update public.product_variants set stock_quantity = stock_quantity + _quantity where id = _variant_id;
    perform set_config('andressco.stock_change', '', true);
  end if;
  return _ledger_id;
end $$;
revoke execute on function public.post_stock_movement(uuid, uuid, text, integer, text, text, text, text,
  text, bigint, bigint, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.post_stock_movement(uuid, uuid, text, integer, text, text, text, text,
  text, bigint, bigint, text, uuid, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Location rules
-- ---------------------------------------------------------------------------
create or replace function public.guard_stock_location() returns trigger
language plpgsql set search_path = public as $$
begin
  new.code := upper(btrim(new.code));
  new.name := btrim(new.name);
  if new.is_default and not new.is_active then
    raise exception 'The default location must stay active.' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if old.is_default and not new.is_default and pg_trigger_depth() < 2 then
      raise exception 'Choose another default location instead of removing this one.' using errcode = '22023';
    end if;
    if old.is_active and not new.is_active and exists (
      select 1 from public.stock_balances
       where location_id = new.id
         and (on_hand > 0 or reserved > 0 or incoming > 0 or quarantine > 0 or in_transit > 0)
    ) then
      raise exception 'This location still holds stock. Move or write off the stock before switching it off.'
        using errcode = '22023';
    end if;
  end if;
  if new.is_default and (tg_op = 'INSERT' or not old.is_default) then
    update public.stock_locations set is_default = false where is_default and id <> new.id;
  end if;
  return new;
end $$;
create trigger stock_locations_guard before insert or update on public.stock_locations
  for each row execute function public.guard_stock_location();
create trigger stock_locations_updated_at before update on public.stock_locations
  for each row execute function public.set_updated_at();
create trigger audit_stock_locations after insert or update or delete on public.stock_locations
  for each row execute function public.audit_row();

-- One starting location so existing stock has a home. It can be renamed in the admin.
insert into public.stock_locations (code, name, is_default) values ('MAIN', 'Main Warehouse', true);

-- ---------------------------------------------------------------------------
-- 6. Existing stock paths now go through the ledger
-- ---------------------------------------------------------------------------
create or replace function public.log_initial_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare _location_id uuid;
begin
  if new.stock_quantity > 0 then
    insert into public.inventory_movements (variant_id, change, quantity_after, reason, created_by)
    values (new.id, new.stock_quantity, new.stock_quantity, 'initial', auth.uid());
    select id into _location_id from public.stock_locations where is_default;
    if _location_id is null then
      raise exception 'No default stock location is set.' using errcode = '22023';
    end if;
    perform public.post_stock_movement(new.id, _location_id, 'on_hand', new.stock_quantity, 'initial',
      'product_variant', new.id::text, 'initial', null, null, null, null, null, false);
  end if;
  return new;
end $$;

create or replace function public.adjust_stock(
  _variant_id uuid, _change integer, _reason text, _note text default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare _after integer; _location_id uuid;
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to adjust stock.' using errcode = '42501';
  end if;
  if _change is null or _change = 0 then
    raise exception 'The stock change must not be zero.' using errcode = '22023';
  end if;
  if _reason is null or _reason not in ('restock','adjustment','correction','return','damage') then
    raise exception 'Unknown stock adjustment reason.' using errcode = '22023';
  end if;
  select id into _location_id from public.stock_locations where is_default;
  if _location_id is null then
    raise exception 'No default stock location is set.' using errcode = '22023';
  end if;

  perform public.post_stock_movement(_variant_id, _location_id, 'on_hand', _change, _reason,
    'stock_adjustment', null, _reason, _note);
  select stock_quantity into _after from public.product_variants where id = _variant_id;

  insert into public.inventory_movements (variant_id, change, quantity_after, reason, note, created_by)
  values (_variant_id, _change, _after, _reason, nullif(btrim(_note), ''), auth.uid());
  return _after;
end $$;
revoke execute on function public.adjust_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, text, text) to authenticated, service_role;

-- Corrections are new rows that point at the row they undo.
create or replace function public.reverse_stock_movement(_ledger_id bigint, _note text default null)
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
revoke execute on function public.reverse_stock_movement(bigint, text) from public, anon;
grant execute on function public.reverse_stock_movement(bigint, text) to authenticated, service_role;

-- Opening balances for stock that existed before this migration.
do $$
declare _location_id uuid; _variant record;
begin
  select id into _location_id from public.stock_locations where is_default;
  for _variant in select id, stock_quantity from public.product_variants where stock_quantity > 0 loop
    perform public.post_stock_movement(_variant.id, _location_id, 'on_hand', _variant.stock_quantity,
      'opening', 'migration', '0008', 'opening', 'Opening balance from existing stock',
      null, null, null, null, false);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Read helpers (run as the caller, so Row Level Security still applies)
-- ---------------------------------------------------------------------------
create view public.stock_location_summary with (security_invoker = true) as
select l.id, l.code, l.name, l.is_active, l.is_default, l.sort_order, l.created_at, l.updated_at,
  coalesce(b.sku_count, 0)::integer as sku_count,
  coalesce(b.on_hand, 0)::integer as on_hand,
  coalesce(b.reserved, 0)::integer as reserved,
  coalesce(b.on_hand - b.reserved, 0)::integer as available,
  coalesce(b.incoming, 0)::integer as incoming,
  coalesce(b.quarantine, 0)::integer as quarantine,
  coalesce(b.in_transit, 0)::integer as in_transit
from public.stock_locations l
left join lateral (
  select count(*) filter (where s.on_hand > 0) as sku_count, sum(s.on_hand) as on_hand,
    sum(s.reserved) as reserved, sum(s.incoming) as incoming, sum(s.quarantine) as quarantine,
    sum(s.in_transit) as in_transit
  from public.stock_balances s where s.location_id = l.id
) b on true;
revoke all on public.stock_location_summary from public, anon;
grant select on public.stock_location_summary to authenticated, service_role;

-- Every balance must equal the sum of its ledger rows. Returns the rows that do not.
create or replace function public.stock_integrity_issues()
returns table (variant_id uuid, location_id uuid, bucket text, balance integer, ledger_total bigint)
language sql stable set search_path = public as $$
  with balances as (
    select s.variant_id, s.location_id, x.bucket, x.quantity
    from public.stock_balances s
    cross join lateral (values ('on_hand', s.on_hand), ('reserved', s.reserved), ('incoming', s.incoming),
      ('quarantine', s.quarantine), ('in_transit', s.in_transit)) as x(bucket, quantity)
  ), ledger as (
    select l.variant_id, l.location_id, l.bucket, sum(l.quantity) as total
    from public.stock_ledger l group by l.variant_id, l.location_id, l.bucket
  )
  select coalesce(b.variant_id, l.variant_id), coalesce(b.location_id, l.location_id),
    coalesce(b.bucket, l.bucket), coalesce(b.quantity, 0), coalesce(l.total, 0)
  from balances b
  full join ledger l on l.variant_id = b.variant_id and l.location_id = b.location_id and l.bucket = b.bucket
  where coalesce(b.quantity, 0) <> coalesce(l.total, 0)
$$;
revoke execute on function public.stock_integrity_issues() from public, anon;
grant execute on function public.stock_integrity_issues() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Keys for the storefront and order system. Only a hash of each key is kept.
-- ---------------------------------------------------------------------------
create table public.api_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{}'
    check (scopes <@ array['availability:read','reservations:write','shipments:write','returns:write']),
  is_active boolean not null default true,
  last_used_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
grant select (id, name, key_prefix, scopes, is_active, last_used_at, created_by, created_at, revoked_at),
  insert (name, key_prefix, key_hash, scopes, created_by),
  update (is_active, revoked_at) on public.api_clients to authenticated;
grant all on public.api_clients to service_role;
alter table public.api_clients enable row level security;
create policy "Inventory managers read API clients" on public.api_clients
  for select to authenticated using (public.can_manage_store());
create policy "Owner issues API keys" on public.api_clients
  for insert to authenticated with check (public.is_super_admin());
create policy "Owner revokes API keys" on public.api_clients
  for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

create or replace function public.create_api_client(_name text, _scopes text[])
returns jsonb
language plpgsql set search_path = public as $$
declare _key text; _id uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Only the owner can issue API keys.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(_name, ''))) < 2 then
    raise exception 'Give the connected system a name of at least 2 characters.' using errcode = '22023';
  end if;
  if coalesce(array_length(_scopes, 1), 0) = 0 then
    raise exception 'Choose at least one permission for this key.' using errcode = '22023';
  end if;
  _key := 'ak_live_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.api_clients (name, key_prefix, key_hash, scopes, created_by)
  values (btrim(_name), left(_key, 14), encode(sha256(convert_to(_key, 'UTF8')), 'hex'), _scopes, auth.uid())
  returning id into _id;
  -- The key is shown once here and cannot be read back afterwards.
  return jsonb_build_object('id', _id, 'api_key', _key);
end $$;
revoke execute on function public.create_api_client(text, text[]) from public, anon;
grant execute on function public.create_api_client(text, text[]) to authenticated, service_role;

create or replace function public.revoke_api_client(_client_id uuid) returns void
language plpgsql set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only the owner can revoke API keys.' using errcode = '42501';
  end if;
  update public.api_clients set is_active = false, revoked_at = now()
   where id = _client_id and is_active;
  if not found then
    raise exception 'That key does not exist or is already revoked.' using errcode = '22023';
  end if;
end $$;
revoke execute on function public.revoke_api_client(uuid) from public, anon;
grant execute on function public.revoke_api_client(uuid) to authenticated, service_role;

-- Remembers answers already given, so the same event sent twice changes stock once.
create table public.api_idempotency_keys (
  client_id uuid not null references public.api_clients(id) on delete restrict,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  endpoint text not null,
  request_hash text not null,
  status_code integer,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (client_id, idempotency_key)
);
grant all on public.api_idempotency_keys to service_role;
alter table public.api_idempotency_keys enable row level security;
create policy "No staff access to API replay records" on public.api_idempotency_keys
  for select to authenticated using (false);
