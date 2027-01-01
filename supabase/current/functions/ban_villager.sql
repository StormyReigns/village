-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.ban_villager(who uuid, g text, why text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare made bigint; me uuid := auth.uid();
begin
  made := public.place_mute(who, g, now() + interval '1 hour', why, 'open');
  perform public.mod_note('banned', g, who, p_ref => made::text, p_subject => '1 hour', p_reason => why);
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, g, 'ban_review', jsonb_build_object('ban', made, 'who', who, 'title', 'A 1-hour ban to review',
    'body', (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = who) || ': ' || btrim(why), 'href', '/staff')
  from public.mod_group(null, me) as s(id);
  return made;
end $function$;
