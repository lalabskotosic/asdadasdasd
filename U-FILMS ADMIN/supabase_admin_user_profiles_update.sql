-- Allow authenticated users (e.g. admins signed into this panel) to update any row in user_profiles.
-- Default setup only allows users to update their own row, which blocks "Manage users" plan edits.
-- Run in Supabase SQL Editor if User Management → Edit → Save fails with an RLS error.
-- Tighten this in production (e.g. only if profiles.role = 'admin' for auth.uid()).

drop policy if exists "user_profiles_update_admin_panel" on public.user_profiles;
create policy "user_profiles_update_admin_panel"
on public.user_profiles
for update
to authenticated
using (true)
with check (true);
