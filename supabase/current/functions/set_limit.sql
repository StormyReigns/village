-- Last changed by 20270110000000_video_ranking.sql
-- Before that: 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.set_limit(p_kind text, p_game text, p_amounts jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid(); d public.limit_kinds%rowtype; s public.limit_settings%rowtype;
  r text; v jsonb; amt int; said text := '';
  names jsonb := '{"new":"New accounts","villager":"Villagers","starter":"Starters","mod":"Game mods","archmod":"ArchMods","admin":"Admin"}';
begin
  if me is null or not public.runs_village(me) then raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001'; end if;
  select * into d from public.limit_kinds x where x.kind = p_kind;
  if d.kind is null then raise exception 'That limit isn''t here.' using errcode = 'P0001'; end if;
  if p_game is not null then
    if not d.per_game then raise exception 'That one is the same in every game.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.games g where g.id = p_game and g.status <> 'archived') then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  end if;
  if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' or p_amounts = '{}' then raise exception 'Nothing to change.' using errcode = 'P0001'; end if;
  if not public.count_write('limit_set', me, 100, interval '1 hour') then
    raise exception 'Slow down a little: 100 changes to settings an hour at most.' using errcode = 'P0001';
  end if;
  -- One change to a limit at a time.
  perform 1 from public.limit_kinds x where x.kind = p_kind for update;
  for r, v in select e.key, e.value from jsonb_each(p_amounts) e order by array_position(array['new', 'villager', 'starter', 'mod', 'archmod', 'admin'], e.key) loop
    if names ->> r is null then raise exception 'That role isn''t here.' using errcode = 'P0001'; end if;
    if d.single then
      -- One number for everyone, never empty.
      if r <> 'villager' then raise exception 'That one is a single number.' using errcode = 'P0001'; end if;
      if v <> '"normal"' and not (jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]{1,4}$' and v::text::int between d.low and d.high) then
        raise exception 'Use a whole number from % to %.', d.low, d.high using errcode = 'P0001';
      end if;
    end if;
    if r = 'admin' and not exists (select 1 from public.profiles p where p.id = me and p.is_founder) then
      raise exception 'Only the Admin changes the Admin''s own limits.' using errcode = 'P0001';
    end if;
    if v = '"normal"' then
      delete from public.limit_settings x where x.kind = p_kind and x.role = r and x.game_id is not distinct from p_game;
      said := said || ', ' || case when d.single then 'back to normal' else (names ->> r) || case when p_game is null then ' back to normal' else ' as the village' end end;
      continue;
    end if;
    if jsonb_typeof(v) = 'null' then
      if r not in ('mod', 'archmod', 'admin') then raise exception '% always keep a number, 1000 at most.', names ->> r using errcode = 'P0001'; end if;
      amt := null;
    elsif jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]{1,4}$' and v::text::int <= 1000 then amt := v::text::int;
    else raise exception 'Use a whole number from 0 to 1000.' using errcode = 'P0001'; end if;
    insert into public.limit_settings (kind, role, game_id, amount, set_by) values (p_kind, r, p_game, amt, me)
    on conflict (kind, role, coalesce(game_id, '')) do update set amount = excluded.amount, set_by = excluded.set_by, set_at = now();
    said := said || ', ' || case when d.single then amt::text else (names ->> r) || ' ' || case when amt is null then 'no limit' when amt = 0 then 'off' else amt::text end end;
  end loop;
  perform public.mod_note('limits_changed', p_game, null, p_ref => p_kind, p_subject => d.title || ': ' || substr(said, 3));
  -- A new weight counts at once.
  if p_kind like 'video\_rank%' then perform public.score_videos(); end if;
end $function$;
