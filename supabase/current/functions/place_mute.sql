-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.place_mute(who uuid, g text, p_until timestamp with time zone, why text, p_review text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me      uuid := auth.uid();
  words   text := btrim(coalesce(why, ''));
  village boolean;
  made    bigint;
begin
  if me is null or not public.can_handle_report(g) then
    raise exception 'Only a moderator can mute someone here.' using errcode = 'P0001';
  end if;
  if g is not null and not exists (select 1 from public.games where id = g) then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = who) then
    raise exception 'That villager isn''t here.' using errcode = 'P0001';
  end if;
  if who = me then raise exception 'You can''t mute yourself.' using errcode = 'P0001'; end if;
  village := public.runs_village(me);
  if public.runs_village(who) or (not village and exists (select 1 from public.moderators m where m.profile_id = who and m.game_id = g)) then
    raise exception 'You can''t mute another moderator.' using errcode = 'P0001';
  end if;
  if char_length(words) not between 3 and 300 then
    raise exception 'Say why, in 3 to 300 characters. They''ll see it.' using errcode = 'P0001';
  end if;
  -- One at a time: two moderators acting on the same person at once wait for each other.
  perform 1 from public.profiles where id = who for update;
  if p_review is not null then
    if exists (select 1 from public.mutes x where x.profile_id = who and (x.game_id is null or x.game_id = g)
               and x.lifted_at is null and (x.until is null or x.until > now())) then
      raise exception 'They''re already banned or muted here.' using errcode = 'P0001';
    end if;
    if not village and exists (select 1 from public.mutes x where x.profile_id = who and x.game_id = g and x.review = 'retracted'
                               and x.reviewed_at > now() - interval '1 day') then
      raise exception 'An ArchMod took back a ban on them here today. Ask in the Staff Room first.' using errcode = 'P0001';
    end if;
  end if;
  if not public.count_write('mute', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 mutes an hour at most.' using errcode = 'P0001';
  end if;
  -- A new one takes the place of the one before it.
  update public.mutes x set lifted_at = now(), lifted_by = me
  where x.profile_id = who and x.game_id is not distinct from g and x.lifted_at is null and (x.until is null or x.until > now());
  insert into public.mutes (profile_id, game_id, until, reason, muted_by, by_village, review)
  values (who, g, p_until, words, me, village, p_review) returning id into made;
  return made;
end $function$;
