-- Last changed by 20261221000000_game_asks.sql
CREATE OR REPLACE FUNCTION public.game_asks_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  new.asker_id := me;
  new.game_id := null;
  new.name := btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g'));
  new.name_key := public.game_name_key(new.name);
  if char_length(new.name) not between 2 and 80 or char_length(new.name_key) < 2 then
    raise exception 'Give the game''s name: 2 to 80 characters.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.games g where g.status <> 'archived'
             and new.name_key in (public.game_name_key(g.title), public.game_name_key(g.short_title))) then
    raise exception 'That game is already in Village.' using errcode = 'P0001';
  end if;
  if not public.count_write('game_asks', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 asks an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
