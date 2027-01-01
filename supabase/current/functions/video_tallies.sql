-- Last changed by 20261220100000_limits.sql
-- Before that: 20261108180000_videos.sql, 20261219200000_video_tidy.sql
CREATE OR REPLACE FUNCTION public.video_tallies(ids uuid[])
 RETURNS TABLE(video_id uuid, helped integer, not_helped integer, plays integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.id,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = 1)::int,
         (select count(*) from public.video_votes vv where vv.video_id = v.id and vv.value = -1)::int,
         (select count(*) from public.video_plays p where p.video_id = v.id and p.viewer not like 'session:%')::int
  from public.videos v
  where v.id = any(ids[1:500]) and v.status = 'live'
$function$;
