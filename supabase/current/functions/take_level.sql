-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.take_level(who uuid, g text, why text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); v_why text := nullif(btrim(why), '');
begin
  if not public.may_give_level(g) then
    raise exception '%', case when g is null then 'Only ArchMods and the Admin do this for the whole village.' else 'Only this game''s chosen moderators, ArchMods and the Admin do this.' end using errcode = 'P0001';
  end if;
  if who = me then raise exception 'Someone else has to do this for you.' using errcode = 'P0001'; end if;
  if char_length(v_why) > 300 then raise exception 'Say why in 300 characters or fewer.' using errcode = 'P0001'; end if;
  perform 1 from public.level_marks k where k.profile_id = who and k.game_id is not distinct from g and k.ended_at is null for update;
  if not found then raise exception 'They don''t have it there.' using errcode = 'P0001'; end if;
  if not public.count_write('level', me, 30, interval '1 day') then
    raise exception 'That''s 30 today, the most there is. More tomorrow.' using errcode = 'P0001';
  end if;
  update public.level_marks k set ended_by = me, ended_at = now(), ended_reason = v_why
  where k.profile_id = who and k.game_id is not distinct from g and k.ended_at is null;
  perform public.mod_note('level_taken', g, who, p_reason => v_why);
end $function$;
