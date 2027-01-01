-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261108180000_videos.sql
CREATE OR REPLACE FUNCTION public.video_votes_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin perform public.limit_votes('video_votes', new.voter_id); return new; end $function$;
