begin;

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  logo_url text,
  logo_storage_path text,
  website_url text check (website_url is null or website_url ~ '^https?://'),
  contact_email text,
  contact_phone text,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0),
  seo_title text,
  seo_description text,
  created_by uuid,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

grant select on public.brands to anon;
grant select, insert, update on public.brands to authenticated;
grant all on public.brands to service_role;

alter table public.brands enable row level security;

create policy "Staff read all brands"
on public.brands for select to authenticated
using (public.is_staff());

create policy "Visitors read active brands"
on public.brands for select to anon
using (is_active);

create policy "Catalog managers add brands"
on public.brands for insert to authenticated
with check (public.can_manage_catalog());

create policy "Catalog managers update brands"
on public.brands for update to authenticated
using (public.can_manage_catalog())
with check (public.can_manage_catalog());

create index brands_active_order_idx on public.brands (is_active, sort_order, name);
create index brands_featured_idx on public.brands (is_featured) where is_featured;

create trigger brands_set_updated_at
before update on public.brands
for each row execute function public.set_updated_at();

alter table public.products
  add column if not exists brand_id uuid references public.brands(id) on delete set null;
create index if not exists products_brand_id_idx on public.products (brand_id);

create or replace view public.admin_brand_catalog
with (security_invoker = true) as
select
  b.id, b.name, b.slug, b.description, b.logo_url, b.logo_storage_path,
  b.website_url, b.contact_email, b.contact_phone, b.is_active, b.is_featured,
  b.sort_order, b.seo_title, b.seo_description, b.created_at, b.updated_at,
  (select count(*)::integer from public.products p where p.brand_id = b.id) as product_count,
  (select count(*)::integer from public.products p where p.brand_id = b.id and p.status = 'published') as published_product_count,
  coalesce((
    select sum(v.stock_quantity)
    from public.products p
    join public.product_variants v on v.product_id = p.id
    where p.brand_id = b.id and v.is_active and v.track_inventory
  ), 0)::integer as inventory_units
from public.brands b;

revoke all on public.admin_brand_catalog from public, anon;
grant select on public.admin_brand_catalog to authenticated, service_role;

create or replace function public.brand_stats()
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'total', (select count(*) from public.admin_brand_catalog),
    'active', (select count(*) from public.admin_brand_catalog where is_active),
    'featured', (select count(*) from public.admin_brand_catalog where is_featured),
    'branded_products', (select count(*) from public.products where brand_id is not null),
    'inventory_units', coalesce((select sum(inventory_units) from public.admin_brand_catalog), 0)::integer
  )
$$;
revoke all on function public.brand_stats() from public, anon;
grant execute on function public.brand_stats() to authenticated, service_role;

create or replace function public.save_brand(_brand_id uuid, _payload jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to manage brands.' using errcode = '42501';
  end if;
  if _brand_id is null or _payload is null
     or nullif(btrim(_payload->>'name'), '') is null
     or nullif(btrim(_payload->>'slug'), '') is null then
    raise exception 'Brand name and slug are required.' using errcode = '22023';
  end if;
  if char_length(btrim(_payload->>'name')) > 120 then
    raise exception 'Brand name must be 120 characters or fewer.' using errcode = '22023';
  end if;
  if _payload->>'slug' !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Use lowercase letters, numbers and hyphens for the slug.' using errcode = '22023';
  end if;
  if nullif(_payload->>'website_url', '') is not null
     and _payload->>'website_url' !~ '^https?://' then
    raise exception 'Website must start with http:// or https://.' using errcode = '22023';
  end if;
  if coalesce(nullif(_payload->>'sort_order', '')::integer, 0) < 0 then
    raise exception 'Display order cannot be negative.' using errcode = '22023';
  end if;

  if exists (select 1 from public.brands where id = _brand_id) then
    update public.brands set
      name = btrim(_payload->>'name'), slug = btrim(_payload->>'slug'),
      description = nullif(btrim(_payload->>'description'), ''),
      logo_url = nullif(btrim(_payload->>'logo_url'), ''),
      logo_storage_path = nullif(_payload->>'logo_storage_path', ''),
      website_url = nullif(btrim(_payload->>'website_url'), ''),
      contact_email = nullif(btrim(_payload->>'contact_email'), ''),
      contact_phone = nullif(btrim(_payload->>'contact_phone'), ''),
      is_active = coalesce((_payload->>'is_active')::boolean, true),
      is_featured = coalesce((_payload->>'is_featured')::boolean, false),
      sort_order = coalesce(nullif(_payload->>'sort_order', '')::integer, 0),
      seo_title = nullif(btrim(_payload->>'seo_title'), ''),
      seo_description = nullif(btrim(_payload->>'seo_description'), '')
    where id = _brand_id;
  else
    insert into public.brands (
      id, name, slug, description, logo_url, logo_storage_path, website_url,
      contact_email, contact_phone, is_active, is_featured, sort_order,
      seo_title, seo_description, created_by
    ) values (
      _brand_id, btrim(_payload->>'name'), btrim(_payload->>'slug'),
      nullif(btrim(_payload->>'description'), ''), nullif(btrim(_payload->>'logo_url'), ''),
      nullif(_payload->>'logo_storage_path', ''), nullif(btrim(_payload->>'website_url'), ''),
      nullif(btrim(_payload->>'contact_email'), ''), nullif(btrim(_payload->>'contact_phone'), ''),
      coalesce((_payload->>'is_active')::boolean, true),
      coalesce((_payload->>'is_featured')::boolean, false),
      coalesce(nullif(_payload->>'sort_order', '')::integer, 0),
      nullif(btrim(_payload->>'seo_title'), ''), nullif(btrim(_payload->>'seo_description'), ''),
      auth.uid()
    );
  end if;
  return _brand_id;
exception
  when unique_violation then
    raise exception 'That brand slug is already in use.' using errcode = '23505';
end;
$$;
revoke all on function public.save_brand(uuid, jsonb) from public, anon;
grant execute on function public.save_brand(uuid, jsonb) to authenticated, service_role;

-- Deletion is intentionally available only through this checked function. Direct
-- table deletion would otherwise clear product assignments through the FK.
create or replace function public.delete_brand(_brand_id uuid, _reassign_to uuid default null)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare _products integer;
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to manage brands.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.brands where id = _brand_id) then
    raise exception 'Brand not found.' using errcode = 'P0002';
  end if;
  select count(*) into _products from public.products where brand_id = _brand_id;
  if _products > 0 then
    if _reassign_to is null or _reassign_to = _brand_id or not exists (
      select 1 from public.brands where id = _reassign_to and is_active
    ) then
      raise exception 'Choose another active brand to receive the assigned products.' using errcode = '22023';
    end if;
    update public.products set brand_id = _reassign_to where brand_id = _brand_id;
  end if;
  delete from public.brands where id = _brand_id;
end;
$$;
revoke all on function public.delete_brand(uuid, uuid) from public, anon;
grant execute on function public.delete_brand(uuid, uuid) to authenticated, service_role;

create or replace view public.admin_product_catalog
with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.short_description, p.description, p.product_type,
  p.category_id, c.name as category_name, p.regular_price, p.sale_price,
  p.cost_price, p.currency, p.status, p.is_featured, p.seo_title,
  p.seo_description, p.published_at, p.created_at, p.updated_at,
  image.url as image_url, image.alt_text as image_alt,
  inventory.skus, coalesce(inventory.variant_count, 0)::integer as variant_count,
  coalesce(inventory.inventory_units, 0)::integer as inventory_units,
  coalesce(inventory.low_stock, false) as low_stock,
  coalesce(inventory.out_of_stock, true) as out_of_stock,
  p.brand_id, br.name as brand_name
from public.products p
left join public.categories c on c.id = p.category_id
left join public.brands br on br.id = p.brand_id
left join lateral (
  select i.url, i.alt_text
  from public.product_images i
  where i.product_id = p.id
  order by i.is_primary desc, i.sort_order, i.created_at
  limit 1
) image on true
left join lateral (
  select
    string_agg(v.sku, ', ' order by v.created_at, v.id) as skus,
    count(*) as variant_count,
    sum(case when v.is_active and v.track_inventory then v.stock_quantity else 0 end) as inventory_units,
    bool_or(v.is_active and v.track_inventory and v.stock_quantity > 0 and v.stock_quantity <= v.low_stock_threshold) as low_stock,
    not bool_or(v.is_active and (not v.track_inventory or v.stock_quantity > 0)) as out_of_stock
  from public.product_variants v
  where v.product_id = p.id
) inventory on true;

revoke all on public.admin_product_catalog from public, anon;
grant select on public.admin_product_catalog to authenticated, service_role;

create or replace function public.save_product(_product_id uuid, _payload jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  _variant jsonb;
  _image jsonb;
  _variant_id uuid;
  _current_stock integer;
  _desired_stock integer;
  _regular numeric(12,2);
  _sale numeric(12,2);
  _cost numeric(12,2);
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to manage products.' using errcode = '42501';
  end if;
  if _product_id is null or _payload is null then
    raise exception 'Product data is required.' using errcode = '22023';
  end if;
  if nullif(btrim(_payload->>'name'), '') is null or nullif(btrim(_payload->>'slug'), '') is null then
    raise exception 'Product name and slug are required.' using errcode = '22023';
  end if;
  if _payload->>'slug' !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Use lowercase letters, numbers and hyphens for the slug.' using errcode = '22023';
  end if;
  if nullif(btrim(_payload->>'product_type'), '') is null then
    raise exception 'Product type is required.' using errcode = '22023';
  end if;
  if _payload->>'status' not in ('draft','published','archived') then
    raise exception 'Unknown product status.' using errcode = '22023';
  end if;
  if _payload->>'currency' !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter uppercase code.' using errcode = '22023';
  end if;
  if jsonb_typeof(_payload->'variants') <> 'array' or jsonb_array_length(_payload->'variants') = 0 then
    raise exception 'At least one inventory item is required.' using errcode = '22023';
  end if;

  _regular := (_payload->>'regular_price')::numeric;
  _sale := nullif(_payload->>'sale_price', '')::numeric;
  _cost := nullif(_payload->>'cost_price', '')::numeric;
  if _regular is null or _regular < 0 or _cost < 0 then
    raise exception 'Prices cannot be negative.' using errcode = '22023';
  end if;
  if _sale is not null and (_sale < 0 or _sale > _regular) then
    raise exception 'Sale price must be between zero and the regular price.' using errcode = '22023';
  end if;

  if exists (select 1 from public.products where id = _product_id) then
    update public.products set
      name = btrim(_payload->>'name'), slug = btrim(_payload->>'slug'),
      short_description = nullif(btrim(_payload->>'short_description'), ''),
      description = nullif(btrim(_payload->>'description'), ''),
      product_type = btrim(_payload->>'product_type'),
      category_id = nullif(_payload->>'category_id', '')::uuid,
      brand_id = nullif(_payload->>'brand_id', '')::uuid,
      regular_price = _regular, sale_price = _sale, cost_price = _cost,
      currency = _payload->>'currency', status = _payload->>'status',
      seo_title = nullif(btrim(_payload->>'seo_title'), ''),
      seo_description = nullif(btrim(_payload->>'seo_description'), ''),
      published_at = case when _payload->>'status' = 'published' then coalesce(published_at, now()) else null end
    where id = _product_id;
  else
    insert into public.products (
      id, name, slug, short_description, description, product_type, category_id, brand_id,
      regular_price, sale_price, cost_price, currency, status, seo_title,
      seo_description, published_at, created_by
    ) values (
      _product_id, btrim(_payload->>'name'), btrim(_payload->>'slug'),
      nullif(btrim(_payload->>'short_description'), ''), nullif(btrim(_payload->>'description'), ''),
      btrim(_payload->>'product_type'), nullif(_payload->>'category_id', '')::uuid,
      nullif(_payload->>'brand_id', '')::uuid,
      _regular, _sale, _cost, _payload->>'currency', _payload->>'status',
      nullif(btrim(_payload->>'seo_title'), ''), nullif(btrim(_payload->>'seo_description'), ''),
      case when _payload->>'status' = 'published' then now() else null end, auth.uid()
    );
  end if;

  -- Omitted variants are deactivated, not deleted, preserving stock and order history.
  update public.product_variants set is_active = false
  where product_id = _product_id and id not in (
    select coalesce(nullif(value->>'id', ''), '00000000-0000-0000-0000-000000000000')::uuid
    from jsonb_array_elements(_payload->'variants')
  );

  for _variant in select value from jsonb_array_elements(_payload->'variants') loop
    if nullif(btrim(_variant->>'sku'), '') is null then
      raise exception 'Every inventory item needs a unique SKU.' using errcode = '22023';
    end if;
    _desired_stock := coalesce(nullif(_variant->>'stock_quantity', '')::integer, 0);
    if _desired_stock < 0 or coalesce(nullif(_variant->>'low_stock_threshold', '')::integer, 0) < 0 then
      raise exception 'Stock and low-stock thresholds cannot be negative.' using errcode = '22023';
    end if;
    _variant_id := nullif(_variant->>'id', '')::uuid;

    if _variant_id is not null and exists (
      select 1 from public.product_variants where id = _variant_id and product_id = _product_id
    ) then
      update public.product_variants set
        sku = btrim(_variant->>'sku'), color = nullif(btrim(_variant->>'color'), ''),
        size = nullif(btrim(_variant->>'size'), ''), barcode = nullif(btrim(_variant->>'barcode'), ''),
        price_override = nullif(_variant->>'price_override', '')::numeric,
        low_stock_threshold = coalesce(nullif(_variant->>'low_stock_threshold', '')::integer, 5),
        is_active = coalesce((_variant->>'is_active')::boolean, true),
        track_inventory = coalesce((_variant->>'track_inventory')::boolean, true),
        allow_backorders = coalesce((_variant->>'allow_backorders')::boolean, false)
      where id = _variant_id;
      select stock_quantity into _current_stock from public.product_variants where id = _variant_id;
      if _desired_stock is distinct from _current_stock then
        perform public.adjust_stock(_variant_id, _desired_stock - _current_stock, 'correction', 'Product editor stock correction');
      end if;
    else
      insert into public.product_variants (
        product_id, sku, color, size, barcode, price_override, stock_quantity,
        low_stock_threshold, is_active, track_inventory, allow_backorders
      ) values (
        _product_id, btrim(_variant->>'sku'), nullif(btrim(_variant->>'color'), ''),
        nullif(btrim(_variant->>'size'), ''), nullif(btrim(_variant->>'barcode'), ''),
        nullif(_variant->>'price_override', '')::numeric, _desired_stock,
        coalesce(nullif(_variant->>'low_stock_threshold', '')::integer, 5),
        coalesce((_variant->>'is_active')::boolean, true),
        coalesce((_variant->>'track_inventory')::boolean, true),
        coalesce((_variant->>'allow_backorders')::boolean, false)
      );
    end if;
  end loop;

  delete from public.product_images
  where product_id = _product_id and id not in (
    select coalesce(nullif(value->>'id', ''), '00000000-0000-0000-0000-000000000000')::uuid
    from jsonb_array_elements(coalesce(_payload->'images', '[]'::jsonb))
  );

  for _image in select value from jsonb_array_elements(coalesce(_payload->'images', '[]'::jsonb)) loop
    if nullif(btrim(_image->>'url'), '') is null then
      raise exception 'Every image needs a storage URL.' using errcode = '22023';
    end if;
    if nullif(_image->>'id', '')::uuid is not null and exists (
      select 1 from public.product_images where id = nullif(_image->>'id', '')::uuid and product_id = _product_id
    ) then
      update public.product_images set
        url = _image->>'url', storage_path = nullif(_image->>'storage_path', ''),
        alt_text = nullif(btrim(_image->>'alt_text'), ''),
        sort_order = coalesce(nullif(_image->>'sort_order', '')::integer, 0),
        is_primary = coalesce((_image->>'is_primary')::boolean, false)
      where id = nullif(_image->>'id', '')::uuid;
    else
      insert into public.product_images (product_id, url, storage_path, alt_text, sort_order, is_primary)
      values (_product_id, _image->>'url', nullif(_image->>'storage_path', ''),
        nullif(btrim(_image->>'alt_text'), ''), coalesce(nullif(_image->>'sort_order', '')::integer, 0),
        coalesce((_image->>'is_primary')::boolean, false));
    end if;
  end loop;

  return _product_id;
end;
$$;
revoke all on function public.save_product(uuid, jsonb) from public, anon;
grant execute on function public.save_product(uuid, jsonb) to authenticated, service_role;

comment on table public.brands is 'ANDRESSCO product brands with storefront visibility, contact, logo and SEO fields.';
comment on function public.delete_brand(uuid, uuid) is 'Deletes a brand only after explicitly reassigning every attached product to another active brand.';

commit;
