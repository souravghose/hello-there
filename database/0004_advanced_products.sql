begin;

alter table public.products
  add column if not exists product_type text not null default 'other',
  add column if not exists cost_price numeric(12,2) check (cost_price is null or cost_price >= 0),
  add column if not exists currency text not null default 'BDT' check (currency ~ '^[A-Z]{3}$');

alter table public.product_variants
  add column if not exists barcode text,
  add column if not exists track_inventory boolean not null default true,
  add column if not exists allow_backorders boolean not null default false;

create index if not exists products_product_type_idx on public.products (product_type);
create index if not exists products_updated_at_idx on public.products (updated_at desc);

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
  coalesce(inventory.out_of_stock, true) as out_of_stock
from public.products p
left join public.categories c on c.id = p.category_id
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

create or replace function public.product_catalog_stats()
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where status = 'published'),
    'draft', count(*) filter (where status = 'draft'),
    'archived', count(*) filter (where status = 'archived'),
    'low_stock', count(*) filter (where low_stock),
    'out_of_stock', count(*) filter (where out_of_stock),
    'inventory_units', coalesce(sum(inventory_units), 0)::integer
  ) from public.admin_product_catalog
$$;
revoke all on function public.product_catalog_stats() from public, anon;
grant execute on function public.product_catalog_stats() to authenticated, service_role;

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
      regular_price = _regular, sale_price = _sale, cost_price = _cost,
      currency = _payload->>'currency', status = _payload->>'status',
      seo_title = nullif(btrim(_payload->>'seo_title'), ''),
      seo_description = nullif(btrim(_payload->>'seo_description'), ''),
      published_at = case when _payload->>'status' = 'published' then coalesce(published_at, now()) else null end
    where id = _product_id;
  else
    insert into public.products (
      id, name, slug, short_description, description, product_type, category_id,
      regular_price, sale_price, cost_price, currency, status, seo_title,
      seo_description, published_at, created_by
    ) values (
      _product_id, btrim(_payload->>'name'), btrim(_payload->>'slug'),
      nullif(btrim(_payload->>'short_description'), ''), nullif(btrim(_payload->>'description'), ''),
      btrim(_payload->>'product_type'), nullif(_payload->>'category_id', '')::uuid,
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

comment on view public.admin_product_catalog is 'Staff catalog list with actual primary image, SKUs and aggregated variant inventory.';
comment on function public.save_product(uuid, jsonb) is 'Validates and atomically saves a product, its variants and image records; stock corrections use adjust_stock.';

commit;