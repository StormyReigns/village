-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20261108180000_videos.sql, 20261219200000_video_tidy.sql, 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.videos_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(current_setting('village.guide_videos', true), '') = 'on' then return new; end if;
  perform public.limit_hold('video', new.added_by, new.game_id);
  perform public.limit_hold('video_day', new.added_by, new.game_id);
  return new;
end $function$;
