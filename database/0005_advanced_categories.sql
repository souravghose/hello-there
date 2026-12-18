alter table public.categories
  add column if not exists is_featured boolean not null default false,
  add column if not exists archived_at timestamp with time zone,
  add column if not exists image_storage_path text;

create index if not exists categories_parent_order_idx on public.categories (parent_id, sort_order, name);
create index if not exists categories_archived_idx on public.categories (archived_at);
create index if not exists categories_featured_idx on public.categories (is_featured) where is_featured;

drop policy "Visitors read active categories" on public.categories;
create policy "Visitors read active categories"
on public.categories for select to anon
using (is_active and archived_at is null);

create or replace function public.guard_category_parent()
returns trigger
language plpgsql
set search_path = public
as $$
declare _cycle boolean;
begin
  if new.parent_id = new.id then
    raise exception 'A category cannot be its own parent.' using errcode = '22023';
  end if;
  if new.parent_id is not null then
    if not exists (select 1 from public.categories where id = new.parent_id and archived_at is null) then
      raise exception 'Choose an existing, non-archived parent category.' using errcode = '22023';
    end if;
    with recursive ancestors as (
      select c.id, c.parent_id from public.categories c where c.id = new.parent_id
      union all
      select c.id, c.parent_id from public.categories c join ancestors a on c.id = a.parent_id
    )
    select exists (select 1 from ancestors where id = new.id) into _cycle;
    if _cycle then
      raise exception 'This parent would create a circular category hierarchy.' using errcode = '22023';
    end if;
  end if;
  if new.sort_order < 0 then
    raise exception 'Display order cannot be negative.' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists categories_parent_guard on public.categories;
create trigger categories_parent_guard
before insert or update of parent_id, sort_order on public.categories
for each row execute function public.guard_category_parent();

create or replace view public.admin_category_catalog
with (security_invoker = true) as
select c.id, c.name, c.slug, c.description, c.parent_id, p.name as parent_name,
       c.image_url, c.image_storage_path, c.sort_order, c.is_active, c.is_featured,
       c.archived_at, c.seo_title, c.seo_description, c.created_at, c.updated_at,
       (select count(*)::integer from public.categories child where child.parent_id = c.id) as child_count,
       (select count(*)::integer from public.products pr where pr.category_id = c.id) as product_count
from public.categories c
left join public.categories p on p.id = c.parent_id;

revoke all on public.admin_category_catalog from public, anon;
grant select on public.admin_category_catalog to authenticated;
grant select on public.admin_category_catalog to service_role;

create or replace function public.category_stats()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'top_level', count(*) filter (where parent_id is null),
    'subcategories', count(*) filter (where parent_id is not null),
    'featured', count(*) filter (where is_featured),
    'visible', count(*) filter (where is_active and archived_at is null)
  ) from public.admin_category_catalog
$$;
revoke all on function public.category_stats() from public, anon;
grant execute on function public.category_stats() to authenticated, service_role;

create or replace function public.save_category(_category_id uuid, _payload jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to manage categories.' using errcode = '42501';
  end if;
  if _category_id is null or _payload is null
     or nullif(btrim(_payload->>'name'), '') is null
     or nullif(btrim(_payload->>'slug'), '') is null then
    raise exception 'Category name and slug are required.' using errcode = '22023';
  end if;
  if _payload->>'slug' !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Use lowercase letters, numbers and hyphens for the slug.' using errcode = '22023';
  end if;
  if exists (select 1 from public.categories where id = _category_id) then
    update public.categories set
      name = btrim(_payload->>'name'), slug = btrim(_payload->>'slug'),
      description = nullif(btrim(_payload->>'description'), ''),
      parent_id = nullif(_payload->>'parent_id', '')::uuid,
      image_url = nullif(btrim(_payload->>'image_url'), ''),
      image_storage_path = nullif(_payload->>'image_storage_path', ''),
      is_active = coalesce((_payload->>'is_active')::boolean, true),
      is_featured = coalesce((_payload->>'is_featured')::boolean, false),
      sort_order = coalesce(nullif(_payload->>'sort_order', '')::integer, 0),
      seo_title = nullif(btrim(_payload->>'seo_title'), ''),
      seo_description = nullif(btrim(_payload->>'seo_description'), '')
    where id = _category_id;
  else
    insert into public.categories (
      id, name, slug, description, parent_id, image_url, image_storage_path,
      sort_order, is_active, is_featured, seo_title, seo_description
    ) values (
      _category_id, btrim(_payload->>'name'), btrim(_payload->>'slug'),
      nullif(btrim(_payload->>'description'), ''), nullif(_payload->>'parent_id', '')::uuid,
      nullif(btrim(_payload->>'image_url'), ''), nullif(_payload->>'image_storage_path', ''),
      coalesce(nullif(_payload->>'sort_order', '')::integer, 0),
      coalesce((_payload->>'is_active')::boolean, true),
      coalesce((_payload->>'is_featured')::boolean, false),
      nullif(btrim(_payload->>'seo_title'), ''), nullif(btrim(_payload->>'seo_description'), '')
    );
  end if;
  return _category_id;
exception
  when unique_violation then
    raise exception 'That category slug is already in use.' using errcode = '23505';
end;
$$;
revoke all on function public.save_category(uuid, jsonb) from public, anon;
grant execute on function public.save_category(uuid, jsonb) to authenticated, service_role;

create or replace function public.delete_category(_category_id uuid, _reassign_to uuid default null)
returns void
language plpgsql
set search_path = public
as $$
declare _products integer;
begin
  if not public.can_manage_catalog() then
    raise exception 'You are not allowed to manage categories.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.categories where id = _category_id) then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.categories where parent_id = _category_id) then
    raise exception 'Move or delete its subcategories before deleting this category.' using errcode = '22023';
  end if;
  select count(*) into _products from public.products where category_id = _category_id;
  if _products > 0 then
    if _reassign_to is null or _reassign_to = _category_id or not exists (
      select 1 from public.categories where id = _reassign_to and archived_at is null
    ) then
      raise exception 'Choose another active category to receive the assigned products.' using errcode = '22023';
    end if;
    update public.products set category_id = _reassign_to where category_id = _category_id;
  end if;
  delete from public.categories where id = _category_id;
end;
$$;
revoke all on function public.delete_category(uuid, uuid) from public, anon;
grant execute on function public.delete_category(uuid, uuid) to authenticated, service_role;