-- Last changed by 20270109000000_youtube_details.sql
CREATE OR REPLACE FUNCTION public.youtube_lookup()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); everyone constant uuid := '00000000-0000-0000-0000-000000000000';
begin
  if me is null then raise exception 'Sign in to add a video.' using errcode = 'P0001'; end if;
  if not public.count_write('youtube_lookup', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 new links an hour at most.' using errcode = 'P0001';
  end if;
  if not public.count_write('youtube_lookup_all', everyone, 1500, interval '1 day') then
    raise exception 'The village has looked up a lot of videos today. Try again tomorrow.' using errcode = 'P0001';
  end if;
end $function$;
