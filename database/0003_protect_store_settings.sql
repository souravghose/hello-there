-- =============================================================================
-- ANDRESSCO — migration 0003: keep store settings staff-only
-- Applied to the connected external Supabase project on 2026-12-14.
-- Safe to run again: it only removes public access and changes no store data.
-- =============================================================================
begin;

drop policy if exists "Visitors read store settings" on public.store_settings;
revoke all on table public.store_settings from anon;

-- A public storefront must expose an explicit allowlist of safe fields later.
-- Never expose store_settings directly: it contains contact_phone and updated_by.

commit;
