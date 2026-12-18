begin;

-- Run brand deletion with the caller's privileges, as recommended by the
-- Supabase linter. The function still checks the catalog-manager role and
-- requires explicit product reassignment before deleting an assigned brand.
alter function public.delete_brand(uuid, uuid) security invoker;

grant delete on public.brands to authenticated;

create policy "Catalog managers delete brands"
on public.brands for delete to authenticated
using (public.can_manage_catalog());

commit;
