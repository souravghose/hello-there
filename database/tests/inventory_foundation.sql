-- Inventory foundation checks (migration 0008). Run on a throwaway database only,
-- after database/seed/inventory_foundation.sql.
\set ON_ERROR_STOP 1
\set vm '''81000000-0000-4000-8000-000000000002'''
reset role;
select tst.expect((select count(*) from stock_locations where is_default) = 1, 'exactly one default location exists');
select tst.expect((select on_hand from stock_balances b join stock_locations l on l.id = b.location_id
  where b.variant_id = :vm and l.is_default) = 8, 'a new variant''s stock lands in the default location');
select tst.expect((select count(*) from stock_ledger where variant_id = :vm and movement_type = 'initial' and quantity = 8) = 1, 'initial stock writes one ledger row');
select tst.expect((select count(*) from stock_balances where variant_id = '81000000-0000-4000-8000-000000000003') = 0, 'a variant with no stock has no balance row');

-- Viewer (order_manager): may look, may change nothing, including by direct calls.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect((select count(*) from stock_locations) = 2, 'Viewer reads locations');
select tst.expect((select count(*) from stock_balances) > 0 and (select count(*) from stock_ledger) > 0, 'Viewer reads balances and ledger');
select tst.expect((select on_hand from stock_location_summary where code = 'MAIN') >= 13, 'Viewer reads location totals');
select tst.expect_fail($$insert into stock_locations (code, name) values ('HACK', 'Hacked')$$, 'Viewer cannot add a location');
update stock_locations set name = 'Hacked' where code = 'MAIN';
select tst.expect((select name from stock_locations where code = 'MAIN') = 'Main Warehouse', 'Viewer cannot rename a location');
select tst.expect_fail($$select adjust_stock('81000000-0000-4000-8000-000000000002', 1, 'restock')$$, 'Viewer cannot adjust stock');
select tst.expect_fail($$insert into stock_ledger (variant_id, location_id, bucket, movement_type, quantity, balance_after) select '81000000-0000-4000-8000-000000000002', id, 'on_hand', 'restock', 5, 13 from stock_locations where code = 'MAIN'$$, 'Viewer cannot write the ledger directly');
select tst.expect_fail($$update stock_balances set on_hand = 999$$, 'Viewer cannot edit balances directly');
select tst.expect_fail($$select post_stock_movement('81000000-0000-4000-8000-000000000002', (select id from stock_locations where code = 'MAIN'), 'on_hand', 5, 'restock')$$, 'Viewer cannot call the internal stock writer');
select tst.expect_fail($$select reverse_stock_movement((select min(id) from stock_ledger))$$, 'Viewer cannot reverse a movement');
select tst.expect_fail($$select create_api_client('Hack', array['availability:read'])$$, 'Viewer cannot issue an API key');
select tst.expect((select on_hand from stock_balances where variant_id = :vm) = 8, 'Viewer attempts changed nothing');

-- Warehouse Staff (editor): may move stock, nothing else.
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect(adjust_stock(:vm, 6, 'restock', 'Seed delivery') = 14, 'Warehouse Staff restock +6 gives 14');
select tst.expect((select on_hand from stock_balances where variant_id = :vm) = 14, 'balance follows the adjustment');
select tst.expect((select balance_after from stock_ledger where variant_id = :vm and movement_type = 'restock') = 14, 'ledger row records the balance after');
select tst.expect((select actor_id from stock_ledger where variant_id = :vm and movement_type = 'restock') = '00000000-0000-0000-0000-00000000000b', 'ledger row records who did it');
select tst.expect_fail($$select adjust_stock('81000000-0000-4000-8000-000000000002', -15, 'damage')$$, 'stock cannot go below zero');
select tst.expect((select on_hand from stock_balances where variant_id = :vm) = 14 and (select stock_quantity from product_variants where id = :vm) = 14, 'a refused change leaves stock untouched');
select tst.expect_fail($$insert into stock_locations (code, name) values ('WH-2', 'Second')$$, 'Warehouse Staff cannot add a location');
select tst.expect_fail($$select reverse_stock_movement((select id from stock_ledger where movement_type = 'restock' and variant_id = '81000000-0000-4000-8000-000000000002'))$$, 'Warehouse Staff cannot reverse a movement');
select tst.expect_fail($$select post_stock_movement('81000000-0000-4000-8000-000000000002', (select id from stock_locations where code = 'MAIN'), 'on_hand', 5, 'restock')$$, 'Warehouse Staff cannot call the internal stock writer');
select tst.expect_fail($$delete from stock_ledger$$, 'Warehouse Staff cannot delete ledger rows');
select tst.expect_fail($$update stock_ledger set quantity = 1$$, 'Warehouse Staff cannot edit ledger rows');

-- Inventory Manager (admin): locations and reversals.
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000e';
insert into stock_locations (code, name, sort_order) values ('ctg-01', '  Chattogram Depot ', 2);
select tst.expect((select count(*) from stock_locations where code = 'CTG-01' and name = 'Chattogram Depot') = 1, 'Inventory Manager adds a location; code and name are tidied');
select tst.expect_fail($$insert into stock_locations (code, name) values ('CTG-01', 'Duplicate')$$, 'duplicate location code refused');
select tst.expect_fail($$insert into stock_locations (code, name) values ('x', 'Bad code')$$, 'invalid location code refused');
select tst.expect_fail($$delete from stock_locations where code = 'CTG-01'$$, 'locations can never be deleted');

select reverse_stock_movement((select id from stock_ledger where variant_id = :vm and movement_type = 'restock'), 'Wrong delivery');
select tst.expect((select on_hand from stock_balances where variant_id = :vm) = 8 and (select stock_quantity from product_variants where id = :vm) = 8, 'a reversal restores the balance');
select tst.expect((select count(*) from stock_ledger r join stock_ledger o on o.id = r.reversal_of where r.movement_type = 'reversal' and r.quantity = -6 and o.quantity = 6) = 1, 'the reversal is a new row pointing at the original');
select tst.expect_fail($$select reverse_stock_movement((select id from stock_ledger where movement_type = 'restock' and variant_id = '81000000-0000-4000-8000-000000000002'))$$, 'a movement cannot be reversed twice');
select tst.expect_fail($$select reverse_stock_movement((select id from stock_ledger where movement_type = 'reversal'))$$, 'a reversal cannot be reversed');
select tst.expect_fail($$select create_api_client('Storefront', array['availability:read'])$$, 'Inventory Manager cannot issue an API key');

update stock_locations set is_default = true where code = 'CTG-01';
select tst.expect((select string_agg(code, ',') from stock_locations where is_default) = 'CTG-01', 'choosing a new default clears the old one');
select tst.expect_fail($$update stock_locations set is_active = false where code = 'CTG-01'$$, 'the default location cannot be switched off');
select tst.expect_fail($$update stock_locations set is_default = false where code = 'CTG-01'$$, 'the default cannot simply be removed');
select tst.expect_fail($$update stock_locations set is_active = false where code = 'MAIN'$$, 'a location holding stock cannot be switched off');
update stock_locations set is_default = true where code = 'MAIN';
update stock_locations set is_active = false where code = 'DHK-STORE';
select tst.expect((select not is_active from stock_locations where code = 'DHK-STORE'), 'an empty location can be switched off');
update stock_locations set is_active = true where code = 'DHK-STORE';
select tst.expect((select count(*) from audit_logs where table_name = 'stock_locations') >= 4, 'location changes are written to the audit log');

-- Owner (super_admin): API keys.
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$
declare _result jsonb;
begin
  _result := create_api_client('Storefront', array['availability:read', 'reservations:write']);
  perform set_config('tst.api_key', _result ->> 'api_key', false);
  perform tst.expect(_result ->> 'api_key' like 'ak\_live\_%' and char_length(_result ->> 'api_key') = 72, 'Owner issues an API key');
end $$;
select tst.expect((select count(*) from api_clients where name = 'Storefront' and is_active) = 1, 'Owner sees the new key record');
select tst.expect_fail($$select key_hash from api_clients$$, 'nobody signed in can read key hashes');
select tst.expect_fail($$select create_api_client('Bad', array['everything'])$$, 'unknown key permission refused');
select tst.expect_fail($$select create_api_client('Empty', array[]::text[])$$, 'a key needs at least one permission');
select tst.expect_fail($$select * from api_idempotency_keys$$, 'replay records are not readable by staff');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000e';
select tst.expect((select count(*) from api_clients) = 1, 'Inventory Manager sees key records');
select tst.expect_fail($$select revoke_api_client((select id from api_clients limit 1))$$, 'Inventory Manager cannot revoke a key');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect((select count(*) from api_clients) = 0, 'Warehouse Staff sees no key records');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select revoke_api_client((select id from api_clients where name = 'Storefront'));
select tst.expect((select count(*) from api_clients where not is_active and revoked_at is not null) = 1, 'Owner revokes a key');
select tst.expect_fail($$select revoke_api_client((select id from api_clients limit 1))$$, 'a key cannot be revoked twice');

-- Even the database owner cannot rewrite history.
reset role;
select tst.expect((select key_hash from api_clients where name = 'Storefront') = encode(sha256(convert_to(current_setting('tst.api_key'), 'UTF8')), 'hex'), 'only the SHA-256 hash of the key is stored');
select tst.expect((select char_length(key_prefix) from api_clients where name = 'Storefront') = 14, 'only a short prefix of the key is kept for display');
select tst.expect_fail($$update stock_ledger set quantity = 1$$, 'ledger rows cannot be updated, even by the database owner');
select tst.expect_fail($$delete from stock_ledger$$, 'ledger rows cannot be deleted, even by the database owner');
select tst.expect_fail($$truncate stock_ledger$$, 'the ledger cannot be emptied');

-- Reserved stock: available = on_hand - reserved, never negative.
select post_stock_movement(:vm, (select id from stock_locations where code = 'MAIN'), 'reserved', 3, 'reservation', 'order', 'TEST-1');
select tst.expect((select on_hand - reserved from stock_balances where variant_id = :vm) = 5, 'reserving 3 of 8 leaves 5 available');
select tst.expect_fail($$select post_stock_movement('81000000-0000-4000-8000-000000000002', (select id from stock_locations where code = 'MAIN'), 'reserved', 6, 'reservation', 'order', 'TEST-2')$$, 'cannot reserve more than is available');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect_fail($$select adjust_stock('81000000-0000-4000-8000-000000000002', -6, 'damage')$$, 'a change leaving on hand below reserved is blocked');
select tst.expect(adjust_stock(:vm, -5, 'damage') = 3, 'on hand may drop exactly to the reserved quantity');
reset role;
select post_stock_movement(:vm, (select id from stock_locations where code = 'MAIN'), 'reserved', -3, 'release', 'order', 'TEST-1');
select tst.expect_fail($$select post_stock_movement('81000000-0000-4000-8000-000000000002', (select id from stock_locations where code = 'MAIN'), 'reserved', -1, 'release', 'order', 'TEST-1')$$, 'reserved cannot go below zero');

-- Quarantine is not part of on hand.
select post_stock_movement(:vm, (select id from stock_locations where code = 'MAIN'), 'quarantine', 2, 'quarantine', 'return', 'TEST-R1');
select tst.expect((select on_hand = 3 and quarantine = 2 from stock_balances where variant_id = :vm) and (select stock_quantity from product_variants where id = :vm) = 3, 'quarantined units do not count as on hand');
select tst.expect_fail($$select post_stock_movement('81000000-0000-4000-8000-000000000002', (select id from stock_locations where code = 'MAIN'), 'quarantine', -3, 'write_off')$$, 'quarantine cannot go below zero');

-- Ledger totals equal stock balances, and each variant total equals the sum of its locations.
select tst.expect((select count(*) from stock_integrity_issues()) = 0, 'ledger totals equal stock balances');
select tst.expect(not exists (select 1 from product_variants v where v.stock_quantity <> coalesce((select sum(on_hand) from stock_balances b where b.variant_id = v.id), 0)), 'every variant total equals the sum of its locations');

-- Visitors get nothing.
set role anon;
select tst.expect_fail($$select * from stock_locations$$, 'visitor cannot read locations');
select tst.expect_fail($$select * from stock_balances$$, 'visitor cannot read balances');
select tst.expect_fail($$select * from stock_ledger$$, 'visitor cannot read the ledger');
select tst.expect_fail($$select * from stock_location_summary$$, 'visitor cannot read location totals');
select tst.expect_fail($$select id from api_clients$$, 'visitor cannot read key records');
select tst.expect_fail($$select adjust_stock('81000000-0000-4000-8000-000000000002', 1, 'restock')$$, 'visitor cannot adjust stock');
select tst.expect_fail($$select * from stock_integrity_issues()$$, 'visitor cannot run the integrity check');
reset role;

-- The privileged reversal step is not reachable by people without the role, even called directly.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect_fail($$select app_private.reverse_stock_movement((select min(id) from stock_ledger), 'x')$$, 'Viewer cannot call the private reversal step directly');
set role anon;
select tst.expect_fail($$select app_private.reverse_stock_movement(1, 'x')$$, 'visitor cannot reach the private reversal step');
reset role;

-- Exact privileges, independent of Row Level Security.
select tst.expect(not exists (
  select 1 from unnest(array['stock_locations','stock_balances','stock_ledger','api_clients','api_idempotency_keys','stock_location_summary']) t,
    unnest(array['select','insert','update','delete','truncate']) p
  where has_table_privilege('anon', 'public.' || t, p)), 'visitors hold no privilege on any inventory table');
select tst.expect(not exists (
  select 1 from unnest(array['stock_balances','stock_ledger','api_idempotency_keys','stock_location_summary']) t,
    unnest(array['insert','update','delete','truncate']) p
  where has_table_privilege('authenticated', 'public.' || t, p)), 'signed-in staff hold no write privilege on balances, ledger or replay records');
select tst.expect(not has_table_privilege('authenticated', 'public.stock_locations', 'delete') and not has_table_privilege('authenticated', 'public.stock_locations', 'truncate'), 'signed-in staff cannot delete locations');
select tst.expect(not has_column_privilege('authenticated', 'public.api_clients', 'key_hash', 'select'), 'signed-in staff cannot read key fingerprints');
select tst.expect(not has_table_privilege('service_role', 'public.stock_ledger', 'update') and not has_table_privilege('service_role', 'public.stock_ledger', 'delete'), 'even the service role cannot edit the ledger');
select tst.expect(not has_function_privilege('authenticated', 'public.post_stock_movement(uuid,uuid,text,integer,text,text,text,text,text,bigint,bigint,text,uuid,boolean)', 'execute') and not has_function_privilege('anon', 'public.adjust_stock(uuid,integer,text,text)', 'execute'), 'the internal stock writer is closed to staff and visitors');
