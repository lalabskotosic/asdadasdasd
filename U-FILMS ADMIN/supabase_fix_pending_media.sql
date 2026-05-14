-- Run this in Supabase SQL editor.
-- Fix for separate-upload workflow:
-- 1) allow creating film rows without immediate media URLs
-- 2) clean previously inserted pending:// placeholders

alter table public.films
  alter column poster_url drop not null;

alter table public.films
  alter column video_url drop not null;

update public.films
set
  poster_url = nullif(poster_url, 'pending://poster'),
  video_url = nullif(video_url, 'pending://video')
where poster_url = 'pending://poster'
   or video_url = 'pending://video';

-- Optional check:
-- select id, title, poster_url, video_url from public.films order by created_at desc;
