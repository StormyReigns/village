-- Last changed by 20270118000000_my_play_links.sql
CREATE OR REPLACE FUNCTION public.marks_slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  -- The SQL Editor and seeds aren't a player; a save of only marks that were there already adds nothing.
  if me is null or not exists (select 1 from fresh) then return null; end if;
  if not public.count_write('mark', me, 1200, interval '1 hour') then
    raise exception 'Slow down a little: this will save in a while.' using errcode = 'P0001';
  end if;
  -- Two saves at once can't both add the last ones allowed.
  perform pg_advisory_xact_lock(hashtextextended('marks:' || me::text, 0));
  if exists (select 1 from (select distinct f.game_id from fresh f) f
             where (select count(*) from public.player_marks m where m.profile_id = me and m.game_id = f.game_id) > 5000) then
    raise exception 'You''ve marked 5,000 things in this game, and that''s all it can keep.' using errcode = 'P0001';
  end if;
  return null;
end $function$;
