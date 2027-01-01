-- Last changed by 20270120000000_video_back.sql
CREATE OR REPLACE FUNCTION public.video_removed_here(p_card uuid, p_youtube_id text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare vid public.videos;
begin
  if auth.uid() is null then return null; end if;
  select * into vid from public.videos x where x.card_id = p_card and x.youtube_id = p_youtube_id;
  if vid.id is null then return null; end if;
  return public.video_removal(vid);
end $function$;
