-- Run in Supabase SQL editor.
-- RLS for public.film_comments (plural) — matches default APP_CONFIG.tables.filmComments.

create table if not exists public.film_comments (
  id uuid primary key default gen_random_uuid(),
  film_id uuid references public.films (id) on delete set null,
  film_title text,
  comment_text text,
  body text,
  account_name text,
  profile_name text,
  user_name text,
  user_email text,
  user_avatar text,
  avatar_url text,
  reply_to uuid,
  reply_to_id uuid,
  created_at timestamptz default now()
);

alter table public.film_comments enable row level security;

drop policy if exists "film_comments_select_authenticated" on public.film_comments;
create policy "film_comments_select_authenticated"
on public.film_comments for select
to authenticated
using (true);

drop policy if exists "film_comments_insert_authenticated" on public.film_comments;
create policy "film_comments_insert_authenticated"
on public.film_comments for insert
to authenticated
with check (true);

drop policy if exists "film_comments_update_authenticated" on public.film_comments;
create policy "film_comments_update_authenticated"
on public.film_comments for update
to authenticated
using (true)
with check (true);

drop policy if exists "film_comments_delete_authenticated" on public.film_comments;
create policy "film_comments_delete_authenticated"
on public.film_comments for delete
to authenticated
using (true);
