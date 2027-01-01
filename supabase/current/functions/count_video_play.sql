-- Last changed by 20261219200000_video_tidy.sql
CREATE OR REPLACE FUNCTION public.count_video_play(v uuid, session text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare who text;
begin
  if auth.uid() is not null then who := auth.uid()::text;
  elsif session ~ '^[A-Za-z0-9-]{8,64}$' then who := 'session:' || session;
  else return;
  end if;
  insert into public.video_plays (video_id, viewer)
  select id, who from public.videos where id = v and status = 'live'
  on conflict do nothing;
end $function$;
