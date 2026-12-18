-- =============================================================================
-- ANDRESSCO — migration 0001: core database, permissions and storage
-- Run ONCE in your own Supabase project: Dashboard → SQL Editor → paste → Run.
--
-- Safe by design:
--   * runs in one transaction: if anything fails, nothing is changed;
--   * stops immediately if any ANDRESSCO table already exists (nothing is
--     dropped, replaced or reset);
--   * turns Row Level Security ON for every table it creates.
-- =============================================================================
begin;

-- ---------------------------------------------------------------------------
-- 0. Pre-flight: never overwrite or duplicate existing tables
-- ---------------------------------------------------------------------------
do $$
declare _existing text;
begin
  select string_agg(tablename, ', ' order by tablename) into _existing
  from pg_tables
  where schemaname = 'public'
    and tablename in (
      'profiles','admin_roles','categories','products','product_images','product_variants',
      'inventory_movements','customers','orders','order_items','order_status_history',
      'shop_pages','homepage_sections','media_assets','discount_codes','product_reviews',
      'store_settings','audit_logs');
  if _existing is not null then
    raise exception 'ANDRESSCO migration stopped, nothing was changed. These tables already exist: %. Share this message so the migration can be adapted to reuse them.', _existing;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Profiles and administrator roles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Roles live in their own table, never on the profile, so nobody can edit their own role.
create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','admin','editor','order_manager')),
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Role checks. SECURITY DEFINER so policies can call them without recursion.
-- They only ever look at the caller (auth.uid()), never at a user id passed in.
create or replace function public.current_admin_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.admin_roles where user_id = auth.uid() and is_active
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid() and is_active)
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles
                 where user_id = auth.uid() and is_active and role = 'super_admin')
$$;

-- super_admin + admin: store operations, settings, discounts, customers
create or replace function public.can_manage_store() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles
                 where user_id = auth.uid() and is_active and role in ('super_admin','admin'))
$$;

-- super_admin + admin + editor: products, categories, inventory, content, media, reviews
create or replace function public.can_manage_catalog() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles
                 where user_id = auth.uid() and is_active and role in ('super_admin','admin','editor'))
$$;

-- super_admin + admin + order_manager: orders and customers
create or replace function public.can_manage_orders() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles
                 where user_id = auth.uid() and is_active and role in ('super_admin','admin','order_manager'))
$$;

revoke execute on function public.current_admin_role(), public.is_staff(), public.is_super_admin(),
  public.can_manage_store(), public.can_manage_catalog(), public.can_manage_orders() from public, anon;
grant execute on function public.current_admin_role(), public.is_staff(), public.is_super_admin(),
  public.can_manage_store(), public.can_manage_catalog(), public.can_manage_orders() to authenticated, service_role;

-- Nobody can change, disable or delete their own administrator record from the app.
create or replace function public.guard_admin_roles() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() = coalesce(old.user_id, new.user_id) then
    raise exception 'You cannot change your own administrator access.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id <> old.user_id then
    raise exception 'An administrator record cannot be moved to another user.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger admin_roles_guard before update or delete on public.admin_roles
  for each row execute function public.guard_admin_roles();
create trigger admin_roles_updated_at before update on public.admin_roles
  for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- A profile row for every account (existing and future).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger andressco_on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, email)
select id, email from auth.users on conflict (id) do nothing;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select, insert, update, delete on public.admin_roles to authenticated;
grant all on public.admin_roles to service_role;

alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;

create policy "Own profile or store managers can read profiles" on public.profiles
  for select to authenticated using (id = auth.uid() or public.can_manage_store());
create policy "Users update their own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Own role or super admin can read roles" on public.admin_roles
  for select to authenticated using (user_id = auth.uid() or public.is_super_admin());
create policy "Super admin adds administrators" on public.admin_roles
  for insert to authenticated with check (public.is_super_admin());
create policy "Super admin updates administrators" on public.admin_roles
  for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy "Super admin removes administrators" on public.admin_roles
  for delete to authenticated using (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 3. Catalog: categories, products, images, variants
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  parent_id uuid references public.categories(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index categories_parent_id_idx on public.categories (parent_id);
create index categories_sort_idx on public.categories (sort_order, name);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  short_description text,
  description text,
  category_id uuid references public.categories(id) on delete set null,
  regular_price numeric(12,2) not null check (regular_price >= 0),
  sale_price numeric(12,2) check (sale_price is null or (sale_price >= 0 and sale_price <= regular_price)),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_featured boolean not null default false,
  seo_title text,
  seo_description text,
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_id_idx on public.products (category_id);
create index products_status_idx on public.products (status, created_at desc);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  storage_path text,
  alt_text text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index product_images_product_id_idx on public.product_images (product_id, sort_order);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  color text,
  size text,
  price_override numeric(12,2) check (price_override is null or price_override >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_variants_product_id_idx on public.product_variants (product_id);
create unique index product_variants_option_idx
  on public.product_variants (product_id, coalesce(color, ''), coalesce(size, ''));

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  change integer not null check (change <> 0),
  quantity_after integer not null check (quantity_after >= 0),
  reason text not null check (reason in ('initial','restock','adjustment','correction','return','damage','sale')),
  note text,
  order_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);

create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

-- Stock can only change through adjust_stock(), which is atomic and logged.
create or replace function public.guard_variant_stock() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.stock_quantity is distinct from old.stock_quantity
     and coalesce(current_setting('andressco.stock_change', true), '') <> '1' then
    raise exception 'Stock can only be changed with a stock adjustment.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger product_variants_stock_guard before update on public.product_variants
  for each row execute function public.guard_variant_stock();

create or replace function public.log_initial_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stock_quantity > 0 then
    insert into public.inventory_movements (variant_id, change, quantity_after, reason, created_by)
    values (new.id, new.stock_quantity, new.stock_quantity, 'initial', auth.uid());
  end if;
  return new;
end $$;
create trigger product_variants_initial_stock after insert on public.product_variants
  for each row execute function public.log_initial_stock();

-- Atomic stock change: one statement checks and updates, so stock can never go below zero
-- even when two people adjust the same item at the same moment.
create or replace function public.adjust_stock(
  _variant_id uuid, _change integer, _reason text, _note text default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare _after integer;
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

  perform set_config('andressco.stock_change', '1', true);
  update public.product_variants
     set stock_quantity = stock_quantity + _change
   where id = _variant_id and stock_quantity + _change >= 0
  returning stock_quantity into _after;
  perform set_config('andressco.stock_change', '', true);

  if _after is null then
    raise exception 'Stock was not changed: the item does not exist or stock would go below zero.'
      using errcode = '23514';
  end if;

  insert into public.inventory_movements (variant_id, change, quantity_after, reason, note, created_by)
  values (_variant_id, _change, _after, _reason, nullif(btrim(_note), ''), auth.uid());
  return _after;
end $$;
revoke execute on function public.adjust_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.adjust_stock(uuid, integer, text, text) to authenticated, service_role;

-- Visitors never get internal columns (who created a product).
grant select on public.categories, public.product_images, public.product_variants to anon;
grant select (id, name, slug, short_description, description, category_id, regular_price, sale_price,
  status, is_featured, seo_title, seo_description, published_at, created_at, updated_at)
  on public.products to anon;
grant select, insert, update, delete on public.categories, public.products, public.product_images,
  public.product_variants to authenticated;
grant select on public.inventory_movements to authenticated;
grant all on public.categories, public.products, public.product_images, public.product_variants,
  public.inventory_movements to service_role;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory_movements enable row level security;

-- Visitor (storefront) reads: only what is live. Signed-in accounts get nothing from these:
-- a signed-in account is either staff (policies below) or has no access at all.
create policy "Visitors read active categories" on public.categories
  for select to anon using (is_active);
create policy "Visitors read published products" on public.products
  for select to anon using (status = 'published');
create policy "Visitors read images of published products" on public.product_images
  for select to anon
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
create policy "Visitors read variants of published products" on public.product_variants
  for select to anon
  using (is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));

-- Staff reads and catalog management.
create policy "Staff read all categories" on public.categories
  for select to authenticated using (public.is_staff());
create policy "Catalog managers add categories" on public.categories
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Catalog managers update categories" on public.categories
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Catalog managers delete categories" on public.categories
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read all products" on public.products
  for select to authenticated using (public.is_staff());
create policy "Catalog managers add products" on public.products
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Catalog managers update products" on public.products
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Catalog managers delete products" on public.products
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read all product images" on public.product_images
  for select to authenticated using (public.is_staff());
create policy "Catalog managers add product images" on public.product_images
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Catalog managers update product images" on public.product_images
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Catalog managers delete product images" on public.product_images
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read all variants" on public.product_variants
  for select to authenticated using (public.is_staff());
create policy "Catalog managers add variants" on public.product_variants
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Catalog managers update variants" on public.product_variants
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Catalog managers delete variants" on public.product_variants
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read inventory history" on public.inventory_movements
  for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 4. Customers and orders
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  address_line1 text,
  address_line2 text,
  city text,
  district text,
  postal_code text,
  country text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_user_id_idx on public.customers (user_id);
create index customers_email_idx on public.customers (lower(email));
create index customers_phone_idx on public.customers (phone);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique
    default ('AND-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending','confirmed','processing','shipped','delivered','cancelled','refunded')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid','partially_refunded','refunded','failed')),
  payment_method text,
  currency text not null default 'BDT',
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  shipping_total numeric(12,2) not null default 0 check (shipping_total >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  discount_code text,
  customer_name text,
  customer_email text,
  customer_phone text,
  shipping_address jsonb,
  notes text,
  placed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_status_idx on public.orders (status, placed_at desc);
create index orders_placed_at_idx on public.orders (placed_at desc);

-- Each line keeps the name, SKU, image and price as they were at purchase time.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_label text,
  sku text,
  image_url text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_items_variant_id_idx on public.order_items (variant_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('status','payment')),
  from_value text,
  to_value text not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at desc);

create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create or replace function public.log_order_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, kind, from_value, to_value, changed_by)
    values (new.id, 'status', null, new.status, auth.uid()),
           (new.id, 'payment', null, new.payment_status, auth.uid());
  else
    if new.status is distinct from old.status then
      insert into public.order_status_history (order_id, kind, from_value, to_value, changed_by)
      values (new.id, 'status', old.status, new.status, auth.uid());
    end if;
    if new.payment_status is distinct from old.payment_status then
      insert into public.order_status_history (order_id, kind, from_value, to_value, changed_by)
      values (new.id, 'payment', old.payment_status, new.payment_status, auth.uid());
    end if;
  end if;
  return new;
end $$;
create trigger orders_status_history after insert or update on public.orders
  for each row execute function public.log_order_status();

grant select, insert, update, delete on public.customers, public.orders, public.order_items to authenticated;
grant select on public.order_status_history to authenticated;
grant all on public.customers, public.orders, public.order_items, public.order_status_history to service_role;

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

create policy "Order staff read customers" on public.customers
  for select to authenticated using (public.can_manage_orders());
create policy "Order staff add customers" on public.customers
  for insert to authenticated with check (public.can_manage_orders());
create policy "Order staff update customers" on public.customers
  for update to authenticated using (public.can_manage_orders()) with check (public.can_manage_orders());
create policy "Store managers delete customers" on public.customers
  for delete to authenticated using (public.can_manage_store());

create policy "Order staff read orders" on public.orders
  for select to authenticated using (public.can_manage_orders());
create policy "Order staff add orders" on public.orders
  for insert to authenticated with check (public.can_manage_orders());
create policy "Order staff update orders" on public.orders
  for update to authenticated using (public.can_manage_orders()) with check (public.can_manage_orders());
create policy "Store managers delete orders" on public.orders
  for delete to authenticated using (public.can_manage_store());

create policy "Order staff read order items" on public.order_items
  for select to authenticated using (public.can_manage_orders());
create policy "Order staff add order items" on public.order_items
  for insert to authenticated with check (public.can_manage_orders());
create policy "Order staff update order items" on public.order_items
  for update to authenticated using (public.can_manage_orders()) with check (public.can_manage_orders());
create policy "Store managers delete order items" on public.order_items
  for delete to authenticated using (public.can_manage_store());

create policy "Order staff read order history" on public.order_status_history
  for select to authenticated using (public.can_manage_orders());

-- ---------------------------------------------------------------------------
-- 5. Shop content, media, discounts, reviews, settings
-- ---------------------------------------------------------------------------
create table public.shop_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  draft_content jsonb not null default '{}'::jsonb,
  published_content jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  seo_title text,
  seo_description text,
  published_at timestamptz,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  section_type text not null check (section_type in
    ('hero','featured_products','new_arrivals','best_sellers','category_section','promo_banner','footer')),
  title text,
  draft_content jsonb not null default '{}'::jsonb,
  published_content jsonb,
  is_enabled boolean not null default true,
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index homepage_sections_sort_idx on public.homepage_sections (sort_order);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  storage_path text not null,
  url text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  width integer,
  height integer,
  alt_text text,
  uploaded_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket, storage_path)
);
create index media_assets_created_idx on public.media_assets (created_at desc);

create table public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(btrim(code)) and code <> ''),
  description text,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  value numeric(12,2) not null check (value > 0),
  min_order_value numeric(12,2) check (min_order_value is null or min_order_value >= 0),
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  used_count integer not null default 0 check (used_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percentage' or value <= 100),
  check (usage_limit is null or used_count <= usage_limit)
);

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  reviewer_name text,
  rating integer not null check (rating between 1 and 5),
  title text,
  body text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_reviews_product_idx on public.product_reviews (product_id, status);
create index product_reviews_customer_idx on public.product_reviews (customer_id);

-- One row only.
create table public.store_settings (
  id boolean primary key default true check (id),
  store_name text not null default 'ANDRESSCO',
  logo_url text,
  contact_email text,
  contact_phone text,
  contact_address text,
  currency text not null default 'BDT',
  timezone text not null default 'Asia/Dhaka',
  shipping jsonb not null default '{}'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  seo_title text,
  seo_description text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (true);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_table_idx on public.audit_logs (table_name, record_id);

create trigger shop_pages_updated_at before update on public.shop_pages
  for each row execute function public.set_updated_at();
create trigger homepage_sections_updated_at before update on public.homepage_sections
  for each row execute function public.set_updated_at();
create trigger media_assets_updated_at before update on public.media_assets
  for each row execute function public.set_updated_at();
create trigger discount_codes_updated_at before update on public.discount_codes
  for each row execute function public.set_updated_at();
create trigger product_reviews_updated_at before update on public.product_reviews
  for each row execute function public.set_updated_at();
create trigger store_settings_updated_at before update on public.store_settings
  for each row execute function public.set_updated_at();

-- Visitors only ever get the published columns, never drafts.
grant select (id, slug, title, published_content, seo_title, seo_description, published_at)
  on public.shop_pages to anon;
grant select (id, section_type, title, published_content, is_enabled, sort_order, published_at)
  on public.homepage_sections to anon;
grant select (id, product_id, reviewer_name, rating, title, body, status, created_at)
  on public.product_reviews to anon;
-- Store settings are staff-only. A future storefront must expose an explicit
-- allowlist of public fields, never this table (which contains contact_phone).
grant select, insert, update, delete on public.shop_pages, public.homepage_sections,
  public.media_assets, public.discount_codes to authenticated;
grant select, update, delete on public.product_reviews to authenticated;
grant select, update on public.store_settings to authenticated;
grant select on public.audit_logs to authenticated;
grant all on public.shop_pages, public.homepage_sections, public.media_assets, public.discount_codes,
  public.product_reviews, public.store_settings, public.audit_logs to service_role;

alter table public.shop_pages enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.media_assets enable row level security;
alter table public.discount_codes enable row level security;
alter table public.product_reviews enable row level security;
alter table public.store_settings enable row level security;
alter table public.audit_logs enable row level security;

create policy "Visitors read published pages" on public.shop_pages
  for select to anon using (status = 'published');
create policy "Staff read pages" on public.shop_pages
  for select to authenticated using (public.is_staff());
create policy "Content managers add pages" on public.shop_pages
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Content managers update pages" on public.shop_pages
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Content managers delete pages" on public.shop_pages
  for delete to authenticated using (public.can_manage_catalog());

create policy "Visitors read published sections" on public.homepage_sections
  for select to anon using (status = 'published' and is_enabled);
create policy "Staff read sections" on public.homepage_sections
  for select to authenticated using (public.is_staff());
create policy "Content managers add sections" on public.homepage_sections
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Content managers update sections" on public.homepage_sections
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Content managers delete sections" on public.homepage_sections
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read media" on public.media_assets
  for select to authenticated using (public.is_staff());
create policy "Content managers add media" on public.media_assets
  for insert to authenticated with check (public.can_manage_catalog());
create policy "Content managers update media" on public.media_assets
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Content managers delete media" on public.media_assets
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read discounts" on public.discount_codes
  for select to authenticated using (public.is_staff());
create policy "Store managers add discounts" on public.discount_codes
  for insert to authenticated with check (public.can_manage_store());
create policy "Store managers update discounts" on public.discount_codes
  for update to authenticated using (public.can_manage_store()) with check (public.can_manage_store());
create policy "Store managers delete discounts" on public.discount_codes
  for delete to authenticated using (public.can_manage_store());

create policy "Visitors read approved reviews" on public.product_reviews
  for select to anon
  using (status = 'approved'
         and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
create policy "Staff read all reviews" on public.product_reviews
  for select to authenticated using (public.is_staff());
create policy "Content managers moderate reviews" on public.product_reviews
  for update to authenticated using (public.can_manage_catalog()) with check (public.can_manage_catalog());
create policy "Content managers delete reviews" on public.product_reviews
  for delete to authenticated using (public.can_manage_catalog());

create policy "Staff read store settings" on public.store_settings
  for select to authenticated using (public.is_staff());
create policy "Store managers update settings" on public.store_settings
  for update to authenticated using (public.can_manage_store()) with check (public.can_manage_store());

create policy "Store managers read the audit log" on public.audit_logs
  for select to authenticated using (public.can_manage_store());

-- ---------------------------------------------------------------------------
-- 6. Audit trail (written by the database, never by the app)
-- ---------------------------------------------------------------------------
create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare _old jsonb; _new jsonb;
begin
  if tg_op <> 'INSERT' then _old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then _new := to_jsonb(new); end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce(coalesce(_new, _old) ->> 'id', coalesce(_new, _old) ->> 'user_id'), _old, _new);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger audit_admin_roles after insert or update or delete on public.admin_roles
  for each row execute function public.audit_row();
create trigger audit_categories after insert or update or delete on public.categories
  for each row execute function public.audit_row();
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row();
create trigger audit_product_variants after insert or update or delete on public.product_variants
  for each row execute function public.audit_row();
create trigger audit_orders after insert or update or delete on public.orders
  for each row execute function public.audit_row();
create trigger audit_customers after insert or update or delete on public.customers
  for each row execute function public.audit_row();
create trigger audit_shop_pages after insert or update or delete on public.shop_pages
  for each row execute function public.audit_row();
create trigger audit_homepage_sections after insert or update or delete on public.homepage_sections
  for each row execute function public.audit_row();
create trigger audit_discount_codes after insert or update or delete on public.discount_codes
  for each row execute function public.audit_row();
create trigger audit_product_reviews after update or delete on public.product_reviews
  for each row execute function public.audit_row();
create trigger audit_store_settings after update on public.store_settings
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- 7. Dashboard summary (runs as the caller, so it only counts what they may see)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_summary() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare _result jsonb;
begin
  if not public.is_staff() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  _result := jsonb_build_object(
    'products', (select count(*) from public.products where status <> 'archived'),
    'published_products', (select count(*) from public.products where status = 'published'),
    'categories', (select count(*) from public.categories),
    'low_stock', (select count(*) from public.product_variants
                  where is_active and stock_quantity > 0 and stock_quantity <= low_stock_threshold),
    'out_of_stock', (select count(*) from public.product_variants where is_active and stock_quantity = 0));
  if public.can_manage_orders() then
    _result := _result || jsonb_build_object(
      'orders', (select count(*) from public.orders),
      'pending_orders', (select count(*) from public.orders where status = 'pending'),
      'revenue', (select coalesce(sum(total), 0) from public.orders
                  where payment_status = 'paid' and status not in ('cancelled','refunded')),
      'customers', (select count(*) from public.customers));
  end if;
  return _result;
end $$;
revoke execute on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Storage: image folders in YOUR Supabase Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true), ('media', 'media', true)
on conflict (id) do nothing;

create policy "ANDRESSCO staff list images" on storage.objects
  for select to authenticated
  using (bucket_id in ('product-images','media') and public.is_staff());
create policy "ANDRESSCO content managers upload images" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('product-images','media') and public.can_manage_catalog());
create policy "ANDRESSCO content managers replace images" on storage.objects
  for update to authenticated
  using (bucket_id in ('product-images','media') and public.can_manage_catalog())
  with check (bucket_id in ('product-images','media') and public.can_manage_catalog());
create policy "ANDRESSCO content managers delete images" on storage.objects
  for delete to authenticated
  using (bucket_id in ('product-images','media') and public.can_manage_catalog());

commit;
