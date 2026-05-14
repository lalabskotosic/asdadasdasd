-- Run in Supabase SQL editor (safe to run multiple times).
-- Adds director + release year columns and DELETE policy for films (admin panel).

alter table public.films add column if not exists film_director text;
alter table public.films add column if not exists release_year text;

alter table public.films enable row level security;

drop policy if exists "films_delete" on public.films;
create policy "films_delete" on public.films
for delete to authenticated
using (true);

-- Tighten in production (e.g. only admins).
