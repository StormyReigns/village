-- Last changed by 20270118000000_my_play_links.sql
CREATE OR REPLACE FUNCTION public.save_links(g text, adds jsonb, drops jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in to save this.' using errcode = 'P0001'; end if;
  adds := coalesce(adds, '[]'::jsonb); drops := coalesce(drops, '[]'::jsonb);
  if jsonb_typeof(adds) <> 'array' or jsonb_typeof(drops) <> 'array' or octet_length(adds::text) + octet_length(drops::text) > 100000 then
    raise exception 'Those aren''t links.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(adds) > 200 or jsonb_array_length(drops) > 200 then
    raise exception 'That''s too many at once: 200 at most.' using errcode = 'P0001';
  end if;
  -- 300 an hour. A save refused further down undoes its own count, so only the ones that went through are counted.
  if not public.count_write('link', me, 300, interval '1 hour') then
    raise exception 'Slow down a little: this will save in a while.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(adds || drops) x
             where jsonb_typeof(x) is distinct from 'object' or coalesce(x ->> 'a', '') !~ '^[^.]{1,80}\..{1,160}$' or coalesce(x ->> 'b', '') !~ '^[^.]{1,80}\..{1,160}$'
                or coalesce(x ->> 'run', '') !~ '^[a-z0-9-]{0,24}$') then
    raise exception 'Those aren''t links.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.games x where x.id = g and x.status <> 'archived') then
    raise exception 'That game isn''t here.' using errcode = 'P0001';
  end if;

  -- One player's saves wait for each other, so two at once can't both add the last one allowed.
  perform pg_advisory_xact_lock(hashtextextended('links:' || me::text, 0));

  -- An entry's name in the game is its slug (one of each a game); the Block in front of it is checked too.
  delete from public.player_links l
  using jsonb_array_elements(drops) x, public.cards ca, public.cards cb
  where ca.game_id = g and ca.slug = substr(x ->> 'a', strpos(x ->> 'a', '.') + 1) and ca.block_key = split_part(x ->> 'a', '.', 1)
    and cb.game_id = g and cb.slug = substr(x ->> 'b', strpos(x ->> 'b', '.') + 1) and cb.block_key = split_part(x ->> 'b', '.', 1)
    and l.profile_id = me and l.game_id = g and l.run = coalesce(x ->> 'run', '') and l.a = least(ca.id, cb.id) and l.b = greatest(ca.id, cb.id);

  insert into public.player_links (profile_id, game_id, a, b, run)
  select distinct me, g, least(ca.id, cb.id), greatest(ca.id, cb.id), coalesce(x ->> 'run', '')
  from jsonb_array_elements(adds) x
  join public.cards ca on ca.game_id = g and ca.slug = substr(x ->> 'a', strpos(x ->> 'a', '.') + 1) and ca.block_key = split_part(x ->> 'a', '.', 1)
  join public.cards cb on cb.game_id = g and cb.slug = substr(x ->> 'b', strpos(x ->> 'b', '.') + 1) and cb.block_key = split_part(x ->> 'b', '.', 1)
  where ca.block_key <> cb.block_key
    -- Two Blocks of one Planner that's in the app: who the party comes from, the classes, or what a gear slot draws from.
    and exists (
      select 1 from public.game_blocks p
      cross join lateral (
        select array_agg(k) as keys from (
          select p.plan_setup ->> 'roster' as k union all select p.plan_setup ->> 'classes'
          union all select s ->> 'from' from jsonb_array_elements(case when jsonb_typeof(p.plan_setup -> 'slots') = 'array' then p.plan_setup -> 'slots' else '[]'::jsonb end) s
        ) u where k is not null
      ) uses
      where p.game_id = g and p.type = 'planner' and p.page_key is not null and ca.block_key = any (uses.keys) and cb.block_key = any (uses.keys))
  on conflict do nothing;

  if (select count(*) from public.player_links l where l.profile_id = me and l.game_id = g) > 500 then
    raise exception 'You''ve put 500 things together in this game: take some apart first.' using errcode = 'P0001';
  end if;
  return public.my_links(g);
end $function$;
