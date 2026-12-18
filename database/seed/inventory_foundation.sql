-- Sample data for Phase 1 of Inventory. THROWAWAY TEST DATABASES ONLY: never run on the live store.
\set ON_ERROR_STOP 1
reset role;
set request.jwt.claim.sub = '';

-- Staff: an Inventory Manager (admin) and an active Warehouse Staff member (editor).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000e', 'manager@test.dev')
on conflict (id) do nothing;
insert into public.admin_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000e', 'admin')
on conflict (user_id) do update set role = 'admin', is_active = true;
update public.admin_roles set is_active = true where user_id = '00000000-0000-0000-0000-00000000000b';

insert into public.stock_locations (id, code, name, sort_order)
values ('82000000-0000-4000-8000-000000000001', 'DHK-STORE', 'Dhanmondi Store', 1);

insert into public.products (id, name, slug, regular_price, status)
values ('80000000-0000-4000-8000-000000000001', 'Seed Zip Hoodie', 'seed-zip-hoodie', 3200, 'draft');
insert into public.product_variants (id, product_id, sku, color, size, stock_quantity) values
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'SEED-ZIP-MRN-S', 'Maroon', 'S', 5),
  ('81000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001', 'SEED-ZIP-MRN-M', 'Maroon', 'M', 8),
  ('81000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000001', 'SEED-ZIP-MRN-L', 'Maroon', 'L', 0);
