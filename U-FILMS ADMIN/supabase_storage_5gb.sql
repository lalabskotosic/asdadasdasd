-- Run in Supabase SQL Editor.
-- Sets storage bucket upload limit to 5GB for film videos.
-- 5GB = 5 * 1024 * 1024 * 1024 = 5368709120 bytes

update storage.buckets
set file_size_limit = 5368709120
where id = 'film-videos';

-- Optional: keep thumbnails smaller (e.g., 20MB)
update storage.buckets
set file_size_limit = 20971520
where id = 'film-thumbnails';

-- Verify
select id, file_size_limit
from storage.buckets
where id in ('film-videos', 'film-thumbnails');
