-- Run this in Supabase SQL editor.
-- Creates film content table + helper tables used by admin pages.
--
-- Auth note: If sign-up creates users but login says "Email not confirmed" and no mail arrives,
-- either disable "Confirm email" (Authentication → Providers → Email) for this internal admin app,
-- configure SMTP under Project Settings → Auth, or run supabase_confirm_email.sql once per user.

create table if not exists public.films (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text,
  status text default 'draft',
  thumbnail_url text,
  video_url text,
  total_views bigint default 0,
  created_at timestamptz default now()
);

alter table public.films add column if not exists film_director text;
alter table public.films add column if not exists release_year text;

create table if not exists public.revenue_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  email text,
  amount numeric(12,2) not null default 0,
  status text default 'paid',
  created_at timestamptz default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  email text,
  plan_name text,
  status text,
  start_date timestamptz default now(),
  end_date timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.admin_permissions (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  page text not null,
  can_view boolean default true,
  can_edit boolean default false,
  created_at timestamptz default now(),
  unique (role, page)
);

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text unique not null,
  setting_value text,
  created_at timestamptz default now()
);

-- Optional: profiles table for admin role checks.
-- Must contain role='admin' for allowed users.
create table if not exists public.profiles (
  id uuid primary key,
  user_id uuid unique,
  email text,
  full_name text,
  username text,
  role text default 'user',
  member_role text default 'Professor',
  created_at timestamptz default now()
);

alter table public.profiles
  add column if not exists member_role text default 'Professor';

alter table public.films enable row level security;
alter table public.revenue_records enable row level security;
alter table public.subscriptions enable row level security;
alter table public.admin_permissions enable row level security;
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;

-- Basic signed-in policies. Tighten for production.
drop policy if exists "films_select" on public.films;
create policy "films_select" on public.films for select to authenticated using (true);
drop policy if exists "films_insert" on public.films;
create policy "films_insert" on public.films for insert to authenticated with check (true);

drop policy if exists "films_delete" on public.films;
create policy "films_delete" on public.films for delete to authenticated using (true);

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
for insert to authenticated
with check (auth.uid() = id or auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
for update to authenticated
using (auth.uid() = id or auth.uid() = user_id)
with check (auth.uid() = id or auth.uid() = user_id);

-- Profile row on signup: the browser often has no session yet (email confirmation),
-- so client-side inserts run as anon and fail RLS. This trigger runs as the
-- function owner and creates the profile from auth + signup metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, user_id, email, full_name, role, member_role)
  values (
    new.id,
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1), 'Admin User'),
    'admin',
    coalesce(nullif(trim(new.raw_user_meta_data->>'member_role'), ''), 'Professor')
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name),
    member_role = coalesce(nullif(excluded.member_role, ''), public.profiles.member_role),
    user_id = coalesce(public.profiles.user_id, excluded.user_id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop policy if exists "revenue_select" on public.revenue_records;
create policy "revenue_select" on public.revenue_records for select to authenticated using (true);

drop policy if exists "subscriptions_select" on public.subscriptions;
create policy "subscriptions_select" on public.subscriptions for select to authenticated using (true);

drop policy if exists "permissions_select" on public.admin_permissions;
create policy "permissions_select" on public.admin_permissions for select to authenticated using (true);

drop policy if exists "settings_select" on public.app_settings;
create policy "settings_select" on public.app_settings for select to authenticated using (true);

drop policy if exists "settings_insert" on public.app_settings;
create policy "settings_insert" on public.app_settings for insert to authenticated with check (true);

drop policy if exists "settings_update" on public.app_settings;
create policy "settings_update" on public.app_settings
for update to authenticated using (true) with check (true);

-- Public site members (optional). Admin Users page reads this table.
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text default 'Standard',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles_select_authenticated" on public.user_profiles;
create policy "user_profiles_select_authenticated" on public.user_profiles
for select to authenticated using (true);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own" on public.user_profiles
for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own" on public.user_profiles
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Storage buckets for files.
insert into storage.buckets (id, name, public)
values ('film-thumbnails', 'film-thumbnails', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('film-videos', 'film-videos', true)
on conflict (id) do nothing;

-- Storage policies
drop policy if exists "thumb_public_read" on storage.objects;
create policy "thumb_public_read" on storage.objects
for select to public
using (bucket_id = 'film-thumbnails');

drop policy if exists "thumb_auth_upload" on storage.objects;
create policy "thumb_auth_upload" on storage.objects
for insert to authenticated
with check (bucket_id = 'film-thumbnails');

drop policy if exists "video_public_read" on storage.objects;
create policy "video_public_read" on storage.objects
for select to public
using (bucket_id = 'film-videos');

drop policy if exists "video_auth_upload" on storage.objects;
create policy "video_auth_upload" on storage.objects
for insert to authenticated
with check (bucket_id = 'film-videos');

-- Film comments (admin panel → Comment Management). Table name matches plural film_comments.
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
