-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20270109000000_youtube_details.sql
CREATE OR REPLACE FUNCTION public.videos_to_refresh()
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(array_agg(distinct a.id), '{}')
  from (select v.youtube_id as id from public.videos v where v.status = 'live' union all select public.draft_videos()) a
$function$;
