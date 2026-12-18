-- Brand workflow checks. Run after categories.sql on a throwaway database only.
\set ON_ERROR_STOP 1
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select save_brand('70000000-0000-0000-0000-000000000001', '{
  "name":"Database Test Brand", "slug":"database-test-brand",
  "description":"Throwaway database only", "logo_url":"https://example.com/brand.webp",
  "logo_storage_path":"brands/test/logo.webp", "website_url":"https://example.com",
  "contact_email":"brand@example.com", "contact_phone":"+8801000000000",
  "is_active":true, "is_featured":true, "sort_order":2,
  "seo_title":"Database test brand", "seo_description":"Integration test"
}'::jsonb);
select save_brand('70000000-0000-0000-0000-000000000002', '{
  "name":"Receiving Brand", "slug":"receiving-brand", "description":"",
  "logo_url":null, "logo_storage_path":null, "website_url":"", "contact_email":"",
  "contact_phone":"", "is_active":true, "is_featured":false, "sort_order":3,
  "seo_title":"", "seo_description":""
}'::jsonb);
select save_brand('70000000-0000-0000-0000-000000000003', '{
  "name":"Hidden Brand", "slug":"hidden-brand", "description":"",
  "logo_url":null, "logo_storage_path":null, "website_url":"", "contact_email":"",
  "contact_phone":"", "is_active":false, "is_featured":false, "sort_order":4,
  "seo_title":"", "seo_description":""
}'::jsonb);

select tst.expect((select count(*) from brands where id='70000000-0000-0000-0000-000000000001' and is_active and is_featured and sort_order=2 and contact_email='brand@example.com') = 1, 'save_brand creates complete brand identity');
select tst.expect((brand_stats()->>'total')::integer = 3, 'brand statistics count real brands');
select tst.expect((brand_stats()->>'active')::integer = 2, 'brand statistics count active brands');
select tst.expect((brand_stats()->>'featured')::integer = 1, 'brand statistics count featured brands');
select tst.expect_fail($$select save_brand('70000000-0000-0000-0000-000000000004', '{"name":"Duplicate","slug":"database-test-brand","description":"","logo_url":null,"logo_storage_path":null,"website_url":"","contact_email":"","contact_phone":"","is_active":true,"is_featured":false,"sort_order":0,"seo_title":"","seo_description":""}'::jsonb)$$, 'database refuses duplicate brand slug');
select tst.expect_fail($$select save_brand('70000000-0000-0000-0000-000000000004', '{"name":"Bad Website","slug":"bad-website","description":"","logo_url":null,"logo_storage_path":null,"website_url":"example.com","contact_email":"","contact_phone":"","is_active":true,"is_featured":false,"sort_order":0,"seo_title":"","seo_description":""}'::jsonb)$$, 'database refuses incomplete website URL');

select save_product('50000000-0000-0000-0000-000000000001', jsonb_set('{
  "name":"Database Test Hoodie", "slug":"database-test-hoodie",
  "short_description":"Edited", "description":"Throwaway database only",
  "product_type":"Oversized hoodies", "category_id":"10000000-0000-0000-0000-000000000001",
  "brand_id":"70000000-0000-0000-0000-000000000001",
  "regular_price":"2600", "sale_price":"2100", "cost_price":"1250", "currency":"BDT",
  "status":"published", "seo_title":"Edited", "seo_description":"Edited",
  "variants":[{"sku":"TEST-HOODIE-BLK-M","color":"Black","size":"M","barcode":"","price_override":"","stock_quantity":"4","low_stock_threshold":"5","is_active":true,"track_inventory":true,"allow_backorders":false}],
  "images":[]
}'::jsonb, '{variants,0,id}', to_jsonb((select id::text from product_variants where sku='TEST-HOODIE-BLK-M'))));

select tst.expect((select brand_id from products where id='50000000-0000-0000-0000-000000000001') = '70000000-0000-0000-0000-000000000001', 'save_product assigns a brand');
select tst.expect((select brand_name from admin_product_catalog where id='50000000-0000-0000-0000-000000000001') = 'Database Test Brand', 'product catalog exposes assigned brand name');
select tst.expect((select product_count from admin_brand_catalog where id='70000000-0000-0000-0000-000000000001') = 1, 'brand catalog aggregates assigned products');
select tst.expect((select published_product_count from admin_brand_catalog where id='70000000-0000-0000-0000-000000000001') = 1, 'brand catalog aggregates active products');
select tst.expect((select inventory_units from admin_brand_catalog where id='70000000-0000-0000-0000-000000000001') = 4, 'brand catalog aggregates tracked inventory');
select tst.expect((brand_stats()->>'branded_products')::integer = 1, 'brand statistics count branded products');

select tst.expect_fail($$select delete_brand('70000000-0000-0000-0000-000000000001', null)$$, 'assigned brand cannot delete without reassignment');
select tst.expect((select count(*) from brands where id='70000000-0000-0000-0000-000000000001') = 1, 'failed brand deletion preserves brand');
select delete_brand('70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002');
select tst.expect((select brand_id from products where id='50000000-0000-0000-0000-000000000001') = '70000000-0000-0000-0000-000000000002', 'safe brand deletion reassigns products');
select tst.expect((select count(*) from products where id='50000000-0000-0000-0000-000000000001') = 1, 'safe brand deletion preserves product');
select tst.expect((select count(*) from brands where id='70000000-0000-0000-0000-000000000001') = 0, 'safe brand deletion removes only brand');

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect_fail($$select save_brand('70000000-0000-0000-0000-000000000004', '{"name":"Denied","slug":"denied-brand","description":"","logo_url":null,"logo_storage_path":null,"website_url":"","contact_email":"","contact_phone":"","is_active":true,"is_featured":false,"sort_order":0,"seo_title":"","seo_description":""}'::jsonb)$$, 'order manager cannot save brand');
select tst.expect_fail($$select delete_brand('70000000-0000-0000-0000-000000000002', null)$$, 'order manager cannot delete brand');

reset role; set role anon; reset request.jwt.claim.sub;
select tst.expect((select count(*) from brands where id='70000000-0000-0000-0000-000000000002') = 1, 'visitor can read active brand');
select tst.expect((select count(*) from brands where id='70000000-0000-0000-0000-000000000003') = 0, 'visitor cannot read hidden brand');
select tst.expect_fail($$select * from admin_brand_catalog$$, 'visitor cannot read staff brand catalog');
select tst.expect_fail($$select brand_stats()$$, 'visitor cannot read brand statistics');
select tst.expect_fail($$select save_brand('70000000-0000-0000-0000-000000000004', '{"name":"Anon","slug":"anon-brand"}'::jsonb)$$, 'visitor cannot save brand');
