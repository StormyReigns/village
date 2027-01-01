-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.remove_moderator(who uuid, g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if not public.may_appoint(g) then
    raise exception '%', case when g is null then 'Only the Admin removes ArchMods.' else 'Only ArchMods and the Admin remove game mods.' end using errcode = 'P0001';
  end if;
  if g is null and exists (select 1 from public.profiles where id = who and is_founder) then
    raise exception 'The Admin stays.' using errcode = 'P0001';
  end if;
  if not public.count_write('appoint', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 changes to the team an hour at most.' using errcode = 'P0001';
  end if;
  delete from public.moderators where profile_id = who and game_id is not distinct from g;
  if not found then raise exception 'They''re not a mod there.' using errcode = 'P0001'; end if;
  perform public.mod_note(case when g is null then 'archmod_removed' else 'mod_removed' end, g, who);
end $function$;
