-- Category workflow checks. Run after products.sql on a throwaway database only.
\set ON_ERROR_STOP 1
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select save_category('60000000-0000-0000-0000-000000000001', '{"name":"Clothing","slug":"clothing","description":"Apparel","parent_id":"","image_url":"https://example.com/clothing.webp","image_storage_path":"categories/clothing.webp","is_active":true,"is_featured":true,"sort_order":"10","seo_title":"Clothing","seo_description":"Apparel collection"}'::jsonb);
select save_category('60000000-0000-0000-0000-000000000002', '{"name":"Hoodie styles","slug":"hoodie-styles","description":"","parent_id":"60000000-0000-0000-0000-000000000001","image_url":"","image_storage_path":"","is_active":true,"is_featured":false,"sort_order":"20","seo_title":"","seo_description":""}'::jsonb);
select save_category('60000000-0000-0000-0000-000000000003', '{"name":"Oversized styles","slug":"oversized-styles","description":"","parent_id":"60000000-0000-0000-0000-000000000002","image_url":"","image_storage_path":"","is_active":true,"is_featured":false,"sort_order":"30","seo_title":"","seo_description":""}'::jsonb);

select tst.expect((select count(*) from admin_category_catalog where id='60000000-0000-0000-0000-000000000001' and is_featured and child_count=1) = 1, 'category catalog aggregates child count and featured state');
select tst.expect((category_stats()->>'total')::integer = 4 and (category_stats()->>'subcategories')::integer = 2, 'category statistics include arbitrary hierarchy depth');
select tst.expect_fail($$update categories set parent_id=id where id='60000000-0000-0000-0000-000000000001'$$, 'database prevents self-parenting');
select tst.expect_fail($$update categories set parent_id='60000000-0000-0000-0000-000000000003' where id='60000000-0000-0000-0000-000000000001'$$, 'database prevents circular hierarchy');
select tst.expect_fail($$select save_category('60000000-0000-0000-0000-000000000004', '{"name":"Duplicate","slug":"clothing","parent_id":"","is_active":true,"is_featured":false,"sort_order":"0"}'::jsonb)$$, 'database refuses duplicate category slug');

update products set category_id='60000000-0000-0000-0000-000000000003' where id='50000000-0000-0000-0000-000000000001';
select tst.expect((select product_count from admin_category_catalog where id='60000000-0000-0000-0000-000000000003') = 1, 'category product counts update after assignment');
select tst.expect_fail($$select delete_category('60000000-0000-0000-0000-000000000003', null)$$, 'deletion with products requires reassignment');
select tst.expect_fail($$select delete_category('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001')$$, 'deletion with subcategories is blocked');
select delete_category('60000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001');
select tst.expect((select category_id from products where id='50000000-0000-0000-0000-000000000001') = '10000000-0000-0000-0000-000000000001', 'safe deletion reassigns rather than deletes products');
select tst.expect((select count(*) from products where id='50000000-0000-0000-0000-000000000001') = 1, 'safe deletion preserves product record');
select delete_category('60000000-0000-0000-0000-000000000002', null);
select tst.expect((select child_count from admin_category_catalog where id='60000000-0000-0000-0000-000000000001') = 0, 'child count updates after deletion');

update categories set archived_at=now(), is_active=false where id='60000000-0000-0000-0000-000000000001';
reset role; set role anon; reset request.jwt.claim.sub;
select tst.expect((select count(*) from categories where id='60000000-0000-0000-0000-000000000001') = 0, 'visitor cannot read archived category');
select tst.expect_fail($$select * from admin_category_catalog$$, 'visitor cannot read staff category catalog');
select tst.expect_fail($$select category_stats()$$, 'visitor cannot call category statistics');

reset role; set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect_fail($$select save_category('60000000-0000-0000-0000-000000000005', '{"name":"Denied","slug":"denied-category","parent_id":"","is_active":true,"is_featured":false,"sort_order":"0"}'::jsonb)$$, 'order manager cannot save category');
select tst.expect_fail($$select delete_category('10000000-0000-0000-0000-000000000001', null)$$, 'order manager cannot delete category');
