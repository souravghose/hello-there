-- Permission checks for migration 0001. Run on a throwaway database only (it inserts test rows).
\set ON_ERROR_STOP 1
create schema tst;
create or replace function tst.expect_fail(_sql text, _label text) returns void language plpgsql as $$
begin
  begin execute _sql; exception when others then raise notice 'ok  (blocked) %: %', _label, sqlerrm; return; end;
  raise exception 'FAIL (was allowed): %', _label;
end $$;
create or replace function tst.expect(_cond boolean, _label text) returns void language plpgsql as $$
begin if _cond then raise notice 'ok  %', _label; else raise exception 'FAIL: %', _label; end if; end $$;
grant usage on schema tst to authenticated, anon;

-- owner (super_admin) sets up staff
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tst.expect(current_admin_role() = 'super_admin', 'owner is super_admin');
insert into admin_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000b','editor'),('00000000-0000-0000-0000-00000000000c','order_manager');
select tst.expect_fail($$update admin_roles set role='admin' where user_id='00000000-0000-0000-0000-00000000000a'$$, 'owner cannot change own record');
select tst.expect_fail($$delete from admin_roles where user_id='00000000-0000-0000-0000-00000000000a'$$, 'owner cannot delete own record');

-- stranger: signed in, no role
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select tst.expect(current_admin_role() is null, 'stranger has no role');
select tst.expect((select count(*) from admin_roles) = 0, 'stranger sees no roles');
select tst.expect_fail($$insert into admin_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000d','super_admin')$$, 'stranger cannot grant self super_admin');
select tst.expect_fail($$insert into products (name, slug, regular_price) values ('x','x',1)$$, 'stranger cannot add product');
select tst.expect_fail($$select dashboard_summary()$$, 'stranger cannot read dashboard');
select tst.expect((select count(*) from orders) = 0 and (select count(*) from audit_logs)=0, 'stranger sees no orders/audit');
select tst.expect((select count(*) from products) = 0 and (select count(*) from categories) = 0 and (select count(*) from store_settings) = 0, 'stranger sees no catalog or settings');

-- editor
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into categories (id, name, slug) values ('10000000-0000-0000-0000-000000000001','Hoodies','hoodies');
insert into products (id, name, slug, regular_price, sale_price, status) values
 ('20000000-0000-0000-0000-000000000001','Test draft','test-draft',2500,2000,'draft'),
 ('20000000-0000-0000-0000-000000000002','Test live','test-live',3000,null,'published');
insert into product_variants (id, product_id, sku, color, size, stock_quantity) values
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','T-BLK-M','Black','M',3);
select tst.expect_fail($$insert into products (name, slug, regular_price, sale_price) values ('y','y',10,20)$$, 'sale price above regular price');
select tst.expect_fail($$update product_variants set stock_quantity = 99 where sku='T-BLK-M'$$, 'direct stock edit');
select tst.expect(adjust_stock('30000000-0000-0000-0000-000000000001', -2, 'correction') = 1, 'adjust_stock -2 leaves 1');
select tst.expect_fail($$select adjust_stock('30000000-0000-0000-0000-000000000001', -2, 'correction')$$, 'stock below zero');
select tst.expect((select stock_quantity from product_variants where sku='T-BLK-M') = 1, 'stock still 1 after refused change');
select tst.expect((select count(*) from inventory_movements) = 2, 'two movements logged (initial + correction)');
select tst.expect_fail($$insert into orders (customer_name) values ('z')$$, 'editor cannot add order');
select tst.expect((select count(*) from admin_roles) = 1, 'editor sees only own role');
update admin_roles set role='super_admin' where user_id='00000000-0000-0000-0000-00000000000b';
select tst.expect(current_admin_role() = 'editor', 'editor cannot escalate self (still editor)');
select tst.expect(not (dashboard_summary() ? 'revenue'), 'editor dashboard has no revenue');
select tst.expect_fail($$insert into discount_codes (code, discount_type, value) values ('X10','percentage',10)$$, 'editor cannot add discount');
insert into shop_pages (slug, title, draft_content, published_content, status) values ('about','About','{"secret":"draft"}','{"body":"live"}','published');
insert into storage.objects (bucket_id, name) values ('media','a.png');
select tst.expect_fail($$insert into storage.objects (bucket_id, name) values ('other','a.png')$$, 'upload to other bucket');

-- order manager
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
insert into orders (id, customer_name, total, payment_status) values ('40000000-0000-0000-0000-000000000001','Buyer',3000,'paid');
update orders set status='confirmed' where id='40000000-0000-0000-0000-000000000001';
select tst.expect((select count(*) from order_status_history) = 3, 'order history has 3 entries');
select tst.expect((dashboard_summary()->>'revenue')::numeric = 3000, 'order manager sees revenue 3000');
select tst.expect_fail($$insert into products (name, slug, regular_price) values ('q','q',1)$$, 'order manager cannot add product');
select tst.expect_fail($$insert into storage.objects (bucket_id, name) values ('media','b.png')$$, 'order manager cannot upload');
delete from orders where id='40000000-0000-0000-0000-000000000001';
select tst.expect((select count(*) from orders) = 1, 'order manager cannot delete orders');

-- visitor (anon)
reset request.jwt.claim.sub; set role anon;
select tst.expect((select count(*) from products) = 1 and (select count(id) from products) = 1, 'visitor sees only the published product');
select tst.expect((select count(*) from product_variants) = 1, 'visitor sees variants of published product');
select tst.expect((select published_content->>'body' from shop_pages) = 'live', 'visitor reads published page');
select tst.expect_fail($$select draft_content from shop_pages$$, 'visitor cannot read drafts');
select tst.expect_fail($$select created_by from products$$, 'visitor cannot read who created a product');
select tst.expect_fail($$select customer_id from product_reviews$$, 'visitor cannot read review customer ids');
select tst.expect_fail($$select updated_by from store_settings$$, 'visitor cannot read who changed settings');
select tst.expect_fail($$select contact_phone from store_settings$$, 'visitor cannot read the store phone');
select tst.expect_fail($$select currency from store_settings$$, 'visitor cannot read settings table directly');
select tst.expect_fail($$select * from orders$$, 'visitor cannot read orders');
select tst.expect_fail($$select * from admin_roles$$, 'visitor cannot read roles');
select tst.expect_fail($$select is_staff()$$, 'visitor cannot call role checks');
select tst.expect_fail($$insert into products (name, slug, regular_price) values ('q','q',1)$$, 'visitor cannot add product');

-- owner again
reset role; set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tst.expect((select currency||'/'||timezone from store_settings) = 'BDT/Asia/Dhaka', 'settings default BDT / Asia/Dhaka');
update admin_roles set is_active = false where user_id='00000000-0000-0000-0000-00000000000b';
select tst.expect((select count(*) from audit_logs) > 5, 'audit log is filling');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect(current_admin_role() is null, 'disabled editor loses role');
select tst.expect_fail($$insert into products (name, slug, regular_price) values ('q2','q2',1)$$, 'disabled editor cannot add product');
select tst.expect((select count(*) from products) = 0 and (select count(*) from store_settings) = 0, 'disabled editor sees nothing');
