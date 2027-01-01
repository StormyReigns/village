-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.appoint_moderator(who uuid, g text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); had public.moderators%rowtype; game text;
begin
  if not public.may_appoint(g) then
    raise exception '%', case when g is null then 'Only the Admin appoints ArchMods.' else 'Only ArchMods and the Admin appoint game mods.' end using errcode = 'P0001';
  end if;
  if g is not null then
    select coalesce(short_title, title) into game from public.games where id = g and status <> 'archived';
    if game is null then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  end if;
  -- One at a time for the same person: a village-wide row can't be kept single by the table's own rule (its game is empty).
  perform 1 from public.profiles where id = who for update;
  if not found then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if public.runs_village(who) then raise exception 'They already look after the whole village.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mutes x where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
             and (x.game_id is null or g is null or x.game_id = g)) then
    raise exception 'They''re muted there. Lift that first.' using errcode = 'P0001';
  end if;
  select * into had from public.moderators where profile_id = who and game_id is not distinct from g;
  if had.appointed_at is not null then raise exception 'They''re already a mod there.' using errcode = 'P0001'; end if;
  if not public.count_write('appoint', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 changes to the team an hour at most.' using errcode = 'P0001';
  end if;
  if had.id is not null then
    update public.moderators set appointed_by = me, appointed_at = now() where id = had.id;
  else
    insert into public.moderators (profile_id, game_id, appointed_by, appointed_at) values (who, g, me, now());
  end if;
  perform public.mod_note(case when g is null then 'archmod_added' else 'mod_added' end, g, who);
  insert into public.inbox (profile_id, game_id, type, payload) values (who, g, 'mod_added', jsonb_build_object(
    'title', case when g is null then 'You''re an ArchMod now' else 'You''re a mod of ' || game || ' now' end,
    'body', 'The Staff Room is open to you: reports, the staff chat and the log.', 'href', '/staff'));
end $function$;
