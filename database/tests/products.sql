-- Product workflow checks. Run after permissions.sql on a throwaway database only.
\set ON_ERROR_STOP 1
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select save_product('50000000-0000-0000-0000-000000000001', '{
  "name":"Database Test Hoodie", "slug":"database-test-hoodie",
  "short_description":"Integration test", "description":"Throwaway database only",
  "product_type":"Hoodies", "category_id":"10000000-0000-0000-0000-000000000001",
  "regular_price":"2500", "sale_price":"2000", "cost_price":"1200", "currency":"BDT",
  "status":"draft", "seo_title":"Database test", "seo_description":"Integration test",
  "variants":[{"sku":"TEST-HOODIE-BLK-M","color":"Black","size":"M","barcode":"","price_override":"","stock_quantity":"7","low_stock_threshold":"5","is_active":true,"track_inventory":true,"allow_backorders":false}],
  "images":[{"url":"https://example.com/test-hoodie.webp","storage_path":"test/hoodie.webp","alt_text":"Test hoodie","is_primary":true}]
}'::jsonb);

select tst.expect((select count(*) from products where id='50000000-0000-0000-0000-000000000001' and product_type='Hoodies' and currency='BDT' and regular_price=2500 and sale_price=2000 and cost_price=1200) = 1, 'save_product creates pricing and product type');
select tst.expect((select stock_quantity from product_variants where sku='TEST-HOODIE-BLK-M') = 7, 'save_product creates variant stock');
select tst.expect((select count(*) from inventory_movements where change=7 and reason='initial') = 1, 'new variant stock has initial history');
select tst.expect((select count(*) from product_images where product_id='50000000-0000-0000-0000-000000000001' and is_primary) = 1, 'save_product creates featured image record');
select tst.expect((select inventory_units from admin_product_catalog where id='50000000-0000-0000-0000-000000000001') = 7, 'catalog view aggregates actual stock');
select tst.expect((product_catalog_stats()->>'total')::integer = 3, 'catalog statistics count real products');

select save_product('50000000-0000-0000-0000-000000000001', jsonb_set('{
  "name":"Database Test Hoodie", "slug":"database-test-hoodie",
  "short_description":"Edited", "description":"Throwaway database only",
  "product_type":"Oversized hoodies", "category_id":"10000000-0000-0000-0000-000000000001",
  "regular_price":"2600", "sale_price":"2100", "cost_price":"1250", "currency":"BDT",
  "status":"published", "seo_title":"Edited", "seo_description":"Edited",
  "variants":[{"sku":"TEST-HOODIE-BLK-M","color":"Black","size":"M","barcode":"","price_override":"","stock_quantity":"4","low_stock_threshold":"5","is_active":true,"track_inventory":true,"allow_backorders":false}],
  "images":[]
}'::jsonb, '{variants,0,id}', to_jsonb((select id::text from product_variants where sku='TEST-HOODIE-BLK-M'))));
select tst.expect((select stock_quantity from product_variants where sku='TEST-HOODIE-BLK-M') = 4, 'save_product edits stock through adjustment');
select tst.expect((select count(*) from inventory_movements where change=-3 and reason='correction') = 1, 'stock edit has correction history');
select tst.expect((select count(*) from product_images where product_id='50000000-0000-0000-0000-000000000001') = 0, 'save_product removes omitted image records');
select tst.expect((select status from products where id='50000000-0000-0000-0000-000000000001') = 'published', 'save_product edits status');

select tst.expect_fail($$select save_product('50000000-0000-0000-0000-000000000002', '{"name":"Bad price","slug":"bad-price","product_type":"Hoodies","category_id":"","regular_price":"100","sale_price":"101","cost_price":"","currency":"BDT","status":"draft","short_description":"","description":"","seo_title":"","seo_description":"","variants":[{"sku":"BAD-PRICE","stock_quantity":"0","low_stock_threshold":"5"}],"images":[]}'::jsonb)$$, 'database refuses sale above regular price');
select tst.expect_fail($$select save_product('50000000-0000-0000-0000-000000000003', '{"name":"Duplicate SKU","slug":"duplicate-sku","product_type":"Hoodies","category_id":"","regular_price":"100","sale_price":"","cost_price":"","currency":"BDT","status":"draft","short_description":"","description":"","seo_title":"","seo_description":"","variants":[{"sku":"TEST-HOODIE-BLK-M","stock_quantity":"0","low_stock_threshold":"5"}],"images":[]}'::jsonb)$$, 'database refuses duplicate SKU');

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect_fail($$select save_product('50000000-0000-0000-0000-000000000004', '{"name":"Denied","slug":"denied","product_type":"Hoodies","category_id":"","regular_price":"100","sale_price":"","cost_price":"","currency":"BDT","status":"draft","short_description":"","description":"","seo_title":"","seo_description":"","variants":[{"sku":"DENIED","stock_quantity":"0","low_stock_threshold":"5"}],"images":[]}'::jsonb)$$, 'order manager cannot save product');
reset role; set role anon; reset request.jwt.claim.sub;
select tst.expect_fail($$select * from admin_product_catalog$$, 'visitor cannot read staff catalog view');
