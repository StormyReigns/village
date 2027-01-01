-- Last changed by 20261230100000_mutes.sql
CREATE OR REPLACE FUNCTION public.stop_if_muted(g text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x public.mutes%rowtype;
begin
  if auth.uid() is null then return; end if;  -- the SQL Editor and seeds
  select * into x from public.mutes m
  where m.profile_id = auth.uid() and m.lifted_at is null and (m.until is null or m.until > now())
    and (m.game_id is null or m.game_id = g)
  order by m.game_id nulls first, m.until desc nulls first limit 1;
  if x.id is null then return; end if;
  raise exception 'You''re muted % %. Why: %',
    case when x.game_id is null then 'in the village' else 'in this game' end,
    case when x.until is null then 'until a moderator lifts it' else 'until ' || to_char(x.until at time zone 'UTC', 'FMDD Mon, HH24:MI') || ' UTC' end,
    x.reason using errcode = 'P0001';
end $function$;
