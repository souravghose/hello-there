-- =============================================================================
-- ANDRESSCO — step 2: make yourself the first super administrator
--
-- 1. In Supabase: Authentication → Users → Add user → create your own account
--    (email + password, tick "Auto Confirm User").
-- 2. Replace the email below with that account's email and run this file in
--    the SQL Editor. It must report "1 row" — "0 rows" means the email does
--    not match an account.
-- =============================================================================
insert into public.admin_roles (user_id, role)
select id, 'super_admin' from auth.users where lower(email) = lower('you@example.com')
on conflict (user_id) do update set role = 'super_admin', is_active = true
returning user_id, role, is_active;
