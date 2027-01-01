-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.give_level(who uuid, g text, why text DEFAULT NULL::text)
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
  if g is not null and not exists (select 1 from public.games x where x.id = g and x.status <> 'archived') then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;
  perform 1 from public.profiles p where p.id = who and not public.is_seed(p.id) for update;  -- one at a time for the same person
  if not found then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if public.level_of(who, g) in ('admin', 'archmod', 'mod') then raise exception 'They already moderate here.' using errcode = 'P0001'; end if;
  if public.level_of(who, g) = 'trusted' then raise exception 'They already have it here.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mutes x where x.profile_id = who and x.lifted_at is null and (x.until is null or x.until > now())
             and (x.game_id is null or g is null or x.game_id = g)) then
    raise exception 'They''re muted there. Lift that first.' using errcode = 'P0001';
  end if;
  if not public.count_write('level', me, 30, interval '1 day') then
    raise exception 'That''s 30 today, the most there is. More tomorrow.' using errcode = 'P0001';
  end if;
  insert into public.level_marks (profile_id, game_id, given_by, given_reason) values (who, g, me, v_why);
  perform public.mod_note('level_given', g, who, p_reason => v_why);
end $function$;
