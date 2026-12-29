-- Video cards fill themselves from a YouTube link (Build 56, 2026-12-29; docs/blocks/videos.md).
-- Run any time after 20270104000000_limit_settings.sql, BEFORE the site that goes with it is pushed. Until then nothing
-- on the site changes: adding and watching videos work as they do now. Safe to run twice. No existing row is changed.
--
--   youtube_channels      who makes the videos: name, picture, subscribers (as YouTube gives them)
--   youtube_videos        what YouTube says about a video: title, picture, length, upload date, views, likes, and whether
--                         players can still watch it
--   youtube_lookup()      a signed-in player pasted a link the village doesn't know yet: 30 an hour each, 1,500 a day for
--                         everyone together, so pasting can never use up the day's YouTube allowance
--   videos_to_refresh()   the videos in the app, for the daily job (none: the job stops there)
--   save_youtube()        saves what YouTube said, writing only the rows that changed
--
-- Why two new tables and not columns on `videos`: players add rows to `videos` themselves, so a title or a view count
-- there could be made up. These two can be read by anyone and written only by the site's server (the service role). And a
-- video that's on three entries is saved, and asked about, once.
--
-- YouTube only lets a site keep its details while they're fresh. So a video that went private or was deleted keeps its row,
-- marked 'gone', with the details cleared, and what no video in the app uses any more is deleted by the daily job.
--
-- No timer is added to the database. The daily job runs on Vercel, where the YouTube key is.
-- To undo: drop function public.save_youtube(jsonb, jsonb, boolean), public.videos_to_refresh(), public.youtube_lookup();
--          drop table public.youtube_videos, public.youtube_channels; drop index public.videos_youtube_id_idx;

do $$
begin
  if to_regclass('public.videos') is null or to_regprocedure('public.count_write(text, uuid, int, interval)') is null then
    raise exception 'Run 20261108180000_videos.sql and 20261220100000_limits.sql first.';
  end if;
end $$;

-- 1. The tables ------------------------------------------------------------------------------------------------------------
create table if not exists public.youtube_channels (
  id          text primary key check (id ~ '^UC[A-Za-z0-9_-]{22}$'),
  name        text not null check (length(name) between 1 and 200),
  handle      text check (handle ~ '^@' and length(handle) <= 100),
  avatar_url  text check (avatar_url ~ '^https://' and length(avatar_url) <= 500),
  subscribers bigint check (subscribers >= 0),          -- rounded by YouTube; null when the creator hides it
  changed_at  timestamptz not null default now()
);

create table if not exists public.youtube_videos (
  youtube_id   text primary key check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  -- ok: players can watch it here. gone: private or deleted (YouTube doesn't say which). blocked: only allowed on YouTube.
  state        text not null default 'ok' check (state in ('ok', 'gone', 'blocked')),
  channel_id   text references public.youtube_channels (id),
  title        text check (length(title) between 1 and 200),
  thumb_url    text check (thumb_url ~ '^https://' and length(thumb_url) <= 500),
  seconds      int check (seconds > 0),                 -- null while it's live or not out yet
  published_at timestamptz,
  views        bigint check (views >= 0),               -- null when YouTube doesn't say
  likes        bigint check (likes >= 0),               -- null when the creator hides them
  changed_at   timestamptz not null default now(),      -- when anything here last changed, not when it was last checked
  constraint youtube_videos_ok_has_credit check (state <> 'ok' or (title is not null and channel_id is not null))
);
create index if not exists youtube_videos_channel_fk_idx on public.youtube_videos (channel_id);
create index if not exists videos_youtube_id_idx on public.videos (youtube_id) where status = 'live';

-- Anyone may read them (it's what YouTube shows everyone). Nobody writes them from the browser.
alter table public.youtube_channels enable row level security;
alter table public.youtube_videos enable row level security;
revoke all on public.youtube_channels, public.youtube_videos from public, anon, authenticated;
grant select on public.youtube_channels, public.youtube_videos to anon, authenticated;
drop policy if exists "read channels" on public.youtube_channels;
create policy "read channels" on public.youtube_channels for select using (true);
drop policy if exists "read video details" on public.youtube_videos;
create policy "read video details" on public.youtube_videos for select using (true);

-- 2. Before the site asks YouTube about a pasted link ------------------------------------------------------------------------
create or replace function public.youtube_lookup() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); everyone constant uuid := '00000000-0000-0000-0000-000000000000';
begin
  if me is null then raise exception 'Sign in to add a video.' using errcode = 'P0001'; end if;
  if not public.count_write('youtube_lookup', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 new links an hour at most.' using errcode = 'P0001';
  end if;
  if not public.count_write('youtube_lookup_all', everyone, 1500, interval '1 day') then
    raise exception 'The village has looked up a lot of videos today. Try again tomorrow.' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.youtube_lookup() from public, anon;
grant execute on function public.youtube_lookup() to authenticated;

-- 3. For the site's server only. They run with the caller's own rights, and only the service role may call them. ---------------
-- Every video players could see, once each. Gone ones are asked about again too, so one made public again comes back.
create or replace function public.videos_to_refresh() returns text[]
language sql stable set search_path = public as $$
  select coalesce(array_agg(distinct v.youtube_id), '{}') from public.videos v where v.status = 'live'
$$;

-- p_channels: [{id, name, handle, avatar_url, subscribers}]
-- p_videos:   [{youtube_id, state, channel_id, title, thumb_url, seconds, published_at, views, likes}]
-- p_tidy:     the daily job: also delete what no video in the app uses any more
-- A row that's the same as before isn't touched at all. Answers how many rows were written.
create or replace function public.save_youtube(p_channels jsonb, p_videos jsonb, p_tidy boolean default false)
returns table (channels_written int, videos_written int, deleted int)
language plpgsql set search_path = public as $$
#variable_conflict use_column
declare n int;
begin
  insert into public.youtube_channels as t (id, name, handle, avatar_url, subscribers)
  select distinct on (s.id) s.id, s.name, s.handle, s.avatar_url, s.subscribers
  from jsonb_to_recordset(coalesce(p_channels, '[]')) as s (id text, name text, handle text, avatar_url text, subscribers bigint)
  left join public.youtube_channels old on old.id = s.id
  where old.id is null
     or (old.name, old.handle, old.avatar_url, old.subscribers) is distinct from (s.name, s.handle, s.avatar_url, s.subscribers)
  order by s.id
  on conflict (id) do update set name = excluded.name, handle = excluded.handle, avatar_url = excluded.avatar_url,
    subscribers = excluded.subscribers, changed_at = now();
  get diagnostics channels_written = row_count;

  insert into public.youtube_videos as t (youtube_id, state, channel_id, title, thumb_url, seconds, published_at, views, likes)
  select distinct on (s.youtube_id) s.youtube_id, s.state, s.channel_id, s.title, s.thumb_url, s.seconds, s.published_at, s.views, s.likes
  from (
    -- One that can't be watched here keeps only its mark.
    select r.youtube_id, r.state,
           case when r.state = 'ok' then r.channel_id end   as channel_id,
           case when r.state = 'ok' then r.title end        as title,
           case when r.state = 'ok' then r.thumb_url end    as thumb_url,
           case when r.state = 'ok' then r.seconds end      as seconds,
           case when r.state = 'ok' then r.published_at end as published_at,
           case when r.state = 'ok' then r.views end        as views,
           case when r.state = 'ok' then r.likes end        as likes
    from jsonb_to_recordset(coalesce(p_videos, '[]')) as r
      (youtube_id text, state text, channel_id text, title text, thumb_url text, seconds int, published_at timestamptz, views bigint, likes bigint)
  ) s
  left join public.youtube_videos old on old.youtube_id = s.youtube_id
  where old.youtube_id is null
     or (old.state, old.channel_id, old.title, old.thumb_url, old.seconds, old.published_at, old.views, old.likes)
        is distinct from (s.state, s.channel_id, s.title, s.thumb_url, s.seconds, s.published_at, s.views, s.likes)
  order by s.youtube_id
  on conflict (youtube_id) do update set state = excluded.state, channel_id = excluded.channel_id, title = excluded.title,
    thumb_url = excluded.thumb_url, seconds = excluded.seconds, published_at = excluded.published_at,
    views = excluded.views, likes = excluded.likes, changed_at = now();
  get diagnostics videos_written = row_count;

  deleted := 0;
  if p_tidy then
    -- The day's grace is for a video being added right now: its details are saved a moment before it is.
    delete from public.youtube_videos y
    where y.changed_at < now() - interval '1 day'
      and not exists (select 1 from public.videos v where v.youtube_id = y.youtube_id and v.status = 'live');
    get diagnostics deleted = row_count;
    delete from public.youtube_channels c
    where not exists (select 1 from public.youtube_videos y where y.channel_id = c.id);
    get diagnostics n = row_count;
    deleted := deleted + n;
  end if;
  return next;
end $$;

revoke execute on function public.videos_to_refresh(), public.save_youtube(jsonb, jsonb, boolean) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select on public.videos to service_role;
    grant select, insert, update, delete on public.youtube_channels, public.youtube_videos to service_role;
    grant execute on function public.videos_to_refresh(), public.save_youtube(jsonb, jsonb, boolean) to service_role;
  end if;
end $$;

-- 4. Readout: the first five should say true; the last is how many videos there are to fill ------------------------------------
select
  (select bool_and(c.relrowsecurity) from pg_class c
    where c.oid in ('public.youtube_channels'::regclass, 'public.youtube_videos'::regclass))                      as rules_on,
  has_table_privilege('anon', 'public.youtube_videos', 'select')
    and has_table_privilege('anon', 'public.youtube_channels', 'select')                                          as anyone_reads,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['public.youtube_videos', 'public.youtube_channels']) t
    where has_table_privilege(r, t, 'insert, update, delete, truncate'))                                          as no_player_writes,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r
    where has_function_privilege(r, 'public.save_youtube(jsonb, jsonb, boolean)', 'execute')
       or has_function_privilege(r, 'public.videos_to_refresh()', 'execute'))                                     as only_the_server_saves,
  has_function_privilege('authenticated', 'public.youtube_lookup()', 'execute')
    and not has_function_privilege('anon', 'public.youtube_lookup()', 'execute')                                  as signed_in_only_looks_up,
  cardinality(public.videos_to_refresh())                                                                         as videos_to_fill;
