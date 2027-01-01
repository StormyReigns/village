-- Last changed by 20261220200000_own_drafts.sql
CREATE OR REPLACE FUNCTION public.draft_shows_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if not public.count_write('draft_shows', new.player_id, 200, interval '1 hour') then
    raise exception 'Slow down a little: 200 an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
