-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20270109000000_youtube_details.sql
CREATE OR REPLACE FUNCTION public.save_youtube(p_channels jsonb, p_videos jsonb, p_tidy boolean DEFAULT false)
 RETURNS TABLE(channels_written integer, videos_written integer, deleted integer)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
      and not exists (select 1 from public.videos v where v.youtube_id = y.youtube_id and v.status = 'live')
      and y.youtube_id not in (select public.draft_videos());
    get diagnostics deleted = row_count;
    delete from public.youtube_channels c
    where not exists (select 1 from public.youtube_videos y where y.channel_id = c.id);
    get diagnostics n = row_count;
    deleted := deleted + n;
  end if;
  return next;
end $function$;
