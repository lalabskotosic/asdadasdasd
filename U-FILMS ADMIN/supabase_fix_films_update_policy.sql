-- Run this in Supabase SQL Editor.
-- Allows authenticated admin app users to update film rows
-- (needed for separate thumbnail/video upload updates).

alter table public.films enable row level security;

drop policy if exists "films_update" on public.films;
create policy "films_update" on public.films
for update to authenticated
using (true)
with check (true);

drop policy if exists "films_delete" on public.films;
create policy "films_delete" on public.films
for delete to authenticated
using (true);
