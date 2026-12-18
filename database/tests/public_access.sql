-- Visitor column privileges for migration 0011. Run after permissions.sql on a throwaway database.
\set ON_ERROR_STOP 1

create or replace function tst.expect_public_columns(_table text, _allowed text[])
returns void language plpgsql as $$
begin
  perform 1
  from information_schema.columns c
  where c.table_schema = 'public'
    and c.table_name = _table
    and has_column_privilege('anon', format('public.%I', _table), c.column_name, 'select')
      <> (c.column_name = any(_allowed));
  if found then
    raise exception 'FAIL: anonymous columns differ from the public allowlist for %', _table;
  end if;
  raise notice 'ok  visitor columns exactly match the public allowlist for %', _table;
end $$;

select tst.expect_public_columns('products', array[
  'id', 'name', 'slug', 'short_description', 'description', 'category_id', 'regular_price',
  'sale_price', 'status', 'is_featured', 'seo_title', 'seo_description', 'published_at',
  'created_at', 'updated_at', 'product_type', 'currency', 'brand_id'
]);
select tst.expect_public_columns('product_variants', array[
  'id', 'product_id', 'sku', 'color', 'size', 'price_override', 'stock_quantity', 'is_active',
  'allow_backorders', 'created_at', 'updated_at'
]);
select tst.expect_public_columns('product_images', array[
  'id', 'product_id', 'url', 'alt_text', 'sort_order', 'is_primary', 'created_at'
]);
select tst.expect_public_columns('product_reviews', array[
  'id', 'product_id', 'reviewer_name', 'rating', 'title', 'body', 'status', 'created_at'
]);
select tst.expect_public_columns('categories', array[
  'id', 'name', 'slug', 'description', 'image_url', 'parent_id', 'sort_order', 'is_active',
  'seo_title', 'seo_description', 'created_at', 'updated_at', 'is_featured'
]);
select tst.expect_public_columns('brands', array[
  'id', 'name', 'slug', 'description', 'logo_url', 'website_url', 'is_active', 'is_featured',
  'sort_order', 'seo_title', 'seo_description', 'created_at', 'updated_at'
]);
select tst.expect_public_columns('shop_pages', array[
  'id', 'slug', 'title', 'published_content', 'seo_title', 'seo_description', 'published_at'
]);
select tst.expect_public_columns('homepage_sections', array[
  'id', 'section_type', 'title', 'published_content', 'is_enabled', 'sort_order', 'published_at'
]);

select tst.expect(not exists (
  select 1 from pg_tables t
  where t.schemaname = 'public'
    and t.tablename = any(array[
      'admin_roles', 'audit_logs', 'customers', 'discount_codes', 'inventory_movements',
      'media_assets', 'orders', 'order_items', 'order_status_history', 'profiles', 'store_settings'
    ])
    and (
      has_table_privilege('anon', format('public.%I', t.tablename), 'select')
      or has_table_privilege('anon', format('public.%I', t.tablename), 'insert')
      or has_table_privilege('anon', format('public.%I', t.tablename), 'update')
      or has_table_privilege('anon', format('public.%I', t.tablename), 'delete')
    )
), 'visitor holds no privilege on private administration, customer, order or settings tables');

select tst.expect(not exists (
  select 1 from pg_tables t
  where t.schemaname = 'public'
    and t.tablename = any(array[
      'brands', 'categories', 'homepage_sections', 'product_images', 'product_reviews',
      'product_variants', 'products', 'shop_pages'
    ])
    and (
      has_table_privilege('anon', format('public.%I', t.tablename), 'insert')
      or has_table_privilege('anon', format('public.%I', t.tablename), 'update')
      or has_table_privilege('anon', format('public.%I', t.tablename), 'delete')
    )
), 'visitor holds no write privilege on public storefront tables');

set role anon;
select tst.expect((select name from products where slug = 'test-live') = 'Test live',
  'visitor can still read a published product name and price row');
select tst.expect((select published_content->>'body' from shop_pages where slug = 'about') = 'live',
  'visitor can still read published page content');
select tst.expect_fail($$select cost_price from products$$, 'visitor cannot read product cost');
select tst.expect_fail($$select created_by from products$$, 'visitor cannot read product creator');
select tst.expect_fail($$select low_stock_threshold from product_variants$$, 'visitor cannot read reorder thresholds');
select tst.expect_fail($$select barcode from product_variants$$, 'visitor cannot read internal barcodes');
select tst.expect_fail($$select storage_path from product_images$$, 'visitor cannot read image storage paths');
select tst.expect_fail($$select customer_id from product_reviews$$, 'visitor cannot read review customer references');
select tst.expect_fail($$select archived_at from categories$$, 'visitor cannot read category archive state');
select tst.expect_fail($$select contact_email from brands$$, 'visitor cannot read brand contact email');
select tst.expect_fail($$select created_by from brands$$, 'visitor cannot read brand creator');
select tst.expect_fail($$select draft_content from homepage_sections$$, 'visitor cannot read homepage drafts');
select tst.expect_fail($$select draft_content from shop_pages$$, 'visitor cannot read page drafts');
reset role;
