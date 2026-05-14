-- Run in Supabase SQL editor if Manage Admins shows an RLS / permission error.
-- Ensures authenticated users can read profiles (admin list filters rows where role contains 'admin').

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
for select
to authenticated
using (true);

-- For production, replace using(true) with e.g. only users whose profiles.role contains 'admin'.
