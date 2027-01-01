-- Last changed by 20270101000000_mod_team.sql
-- Before that: 20261230100000_mutes.sql
CREATE OR REPLACE FUNCTION public.unmute_villager(p_mute bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); x public.mutes%rowtype;
begin
  select * into x from public.mutes where id = p_mute for update;
  if me is null or x.id is null or x.profile_id = me or not public.can_handle_report(x.game_id) then
    raise exception 'That mute isn''t yours to lift.' using errcode = 'P0001';
  end if;
  if x.by_village and not public.runs_village(me) then
    raise exception 'A Village moderator has to lift this one.' using errcode = 'P0001';
  end if;
  if x.lifted_at is not null or x.until <= now() then return; end if;
  update public.mutes set lifted_at = now(), lifted_by = me where id = p_mute;
  if x.review = 'open' and public.runs_village(me) then
    update public.mutes set review = 'retracted', reviewed_by = me, reviewed_at = now() where id = p_mute;
    update public.inbox set read_at = now() where type = 'ban_review' and payload ->> 'ban' = p_mute::text and read_at is null;
    perform public.mod_note('ban_retracted', x.game_id, x.profile_id, p_ref => p_mute::text);
  else
    perform public.mod_note('mute_lifted', x.game_id, x.profile_id, p_ref => p_mute::text);
  end if;
end $function$;
