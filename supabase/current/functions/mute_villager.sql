-- Last changed by 20270101000000_mod_team.sql
-- Before that: 20261230100000_mutes.sql
CREATE OR REPLACE FUNCTION public.mute_villager(who uuid, g text, days integer, why text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare made bigint;
begin
  if auth.uid() is null or not public.can_handle_report(g) then
    raise exception 'Only a moderator can mute someone here.' using errcode = 'P0001';
  end if;
  if not public.runs_village(auth.uid()) then
    raise exception 'A game''s mod can ban for 1 hour. Anything longer is up to the ArchMods.' using errcode = 'P0001';
  end if;
  if days is not null and days not in (1, 7, 30) then
    raise exception 'Pick 1, 7 or 30 days, or until it''s lifted.' using errcode = 'P0001';
  end if;
  made := public.place_mute(who, g, now() + make_interval(days => days), why, null);
  perform public.mod_note('muted', g, who, p_ref => made::text, p_subject => coalesce(days || case days when 1 then ' day' else ' days' end, 'until lifted'), p_reason => why);
  return made;
end $function$;
