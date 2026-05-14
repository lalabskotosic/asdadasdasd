-- Run in Supabase SQL editor if deleting leads from User Management fails with RLS.
-- Allows authenticated admins (signed into this panel) to read and delete rows in email_leads.

alter table public.email_leads enable row level security;

drop policy if exists "email_leads_select_authenticated" on public.email_leads;
create policy "email_leads_select_authenticated"
on public.email_leads for select
to authenticated
using (true);

drop policy if exists "email_leads_delete_authenticated" on public.email_leads;
create policy "email_leads_delete_authenticated"
on public.email_leads for delete
to authenticated
using (true);

-- Tighten in production (e.g. only if profiles.role contains 'admin' for auth.uid()).