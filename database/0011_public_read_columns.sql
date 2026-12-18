-- 0011 Replace broad anonymous table grants with the exact columns a storefront may read.
-- The live project's default privileges grant every table privilege to anon when objects are
-- created. Row Level Security filters rows, but it does not hide sensitive columns in visible rows.
begin;

-- Private administration, customer, order and settings records have no anonymous table access.
revoke all on public.admin_roles, public.audit_logs, public.customers, public.discount_codes,
  public.inventory_movements, public.media_assets, public.orders, public.order_items,
  public.order_status_history, public.profiles, public.store_settings
  from public, anon;

-- Remove the inherited table-wide grants before granting individual public columns. Revoking a
-- column alone would not work while the anonymous role still has SELECT on the whole table.
revoke all on public.brands, public.categories, public.homepage_sections, public.product_images,
  public.product_reviews, public.product_variants, public.products, public.shop_pages
  from public, anon;

-- Public catalog identity, merchandising and pricing. Internal cost and staff references stay private.
grant select (
  id, name, slug, short_description, description, category_id, regular_price, sale_price,
  status, is_featured, seo_title, seo_description, published_at, created_at, updated_at,
  product_type, currency, brand_id
) on public.products to anon;

-- Public selling options and availability. Reorder thresholds, inventory behavior and barcodes
-- remain staff-only.
grant select (
  id, product_id, sku, color, size, price_override, stock_quantity, is_active,
  allow_backorders, created_at, updated_at
) on public.product_variants to anon;

grant select (
  id, product_id, url, alt_text, sort_order, is_primary, created_at
) on public.product_images to anon;

grant select (
  id, product_id, reviewer_name, rating, title, body, status, created_at
) on public.product_reviews to anon;

-- Public taxonomy and brand presentation. Storage paths, archive state, brand contacts and staff
-- references remain private.
grant select (
  id, name, slug, description, image_url, parent_id, sort_order, is_active,
  seo_title, seo_description, created_at, updated_at, is_featured
) on public.categories to anon;

grant select (
  id, name, slug, description, logo_url, website_url, is_active, is_featured, sort_order,
  seo_title, seo_description, created_at, updated_at
) on public.brands to anon;

-- Only published content is granted; draft content and editor references are never public columns.
grant select (
  id, slug, title, published_content, seo_title, seo_description, published_at
) on public.shop_pages to anon;

grant select (
  id, section_type, title, published_content, is_enabled, sort_order, published_at
) on public.homepage_sections to anon;

commit;
