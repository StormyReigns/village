-- My map (Build 55, 2026-12-29; docs/blocks/world.md, "My map"): a player's own map of their own world, for games where
-- everyone's world is different. Pins point at the game's Blocks and entries. Private until its maker shares a link.
-- Run after 20270106000000_setup_defaults.sql, BEFORE the site that goes with it is pushed. Safe to run twice.
-- Running it changes nothing anyone sees: the setting starts off in every game. 20270107100000_pokopia_world.sql turns it
-- on for Pokopia, and runs after the site is live.
--
-- What it changes:
-- 1. games.my_map: the game setting, off. Same rights as the other settings: everyone reads it, the game's moderators save
--    it, anyone else signed in suggests it (ship_game, which publishes those, accepts "myMap").
-- 2. player_maps: one map per player per game. Only its owner can read the table, shared or not. Nobody writes to it directly.
-- 3. save_my_map: saves your own map. Every pin is checked and rebuilt. 200 pins, 600 saves an hour.
-- 4. share_my_map: turns your own link on or off. 60 an hour. Someone who's muted can't share; saving stays open, as for parties.
-- 5. shared_map: what anyone with a link sees, signed out too. It leaves out the pins' labels: they're a player's own words,
--    and nothing in the village can report or take down words on a map yet. So a shared map shows only the game's own entries,
--    where they are, and the maker's name.
--
-- 1 changes a few lines inside ship_game as it is in the database now, like 20270106000000. If an older migration that makes
-- ship_game (20261204, 20261215 or 20261231950000) is ever run again, run 20270106000000 and then this one after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'default_skin')
     or to_regprocedure('public.stop_if_muted(text)') is null or to_regprocedure('public.count_write(text, uuid, int, interval)') is null then
    raise exception 'Run 20270106000000_setup_defaults.sql and everything before it first.';
  end if;
end $$;

-- 1. The game setting -------------------------------------------------------------------------------------------------
alter table public.games add column if not exists my_map boolean not null default false;
-- The row rule ("mods change game settings") still lets only the game's moderators through.
grant update (my_map) on public.games to authenticated;

do $patch$
declare
  c     record;
  def   text;
  times int;
begin
  for c in select * from (values
    -- A known setting.
    (1, $a$jsonb_object_keys(s) x where x not in ('title',$a$, $b$jsonb_object_keys(s - 'myMap') x where x not in ('title',$b$),
    -- On or off, and compared with what it was when the Draft was sent, like the others.
    (2, $a$  for k in select x from jsonb_object_keys(s) x where x <> 'pages' loop$a$,
$b$  if s ? 'myMap' and jsonb_typeof(s -> 'myMap') <> 'boolean' then raise exception 'My map is on or off.'; end if;
  cur := cur || jsonb_build_object('myMap', g.my_map);
  for k in select x from jsonb_object_keys(s) x where x <> 'pages' loop$b$),
    -- Saved.
    (3, $a$  update public.games set$a$, $b$  update public.games set
    my_map       = case when s ? 'myMap' then (s ->> 'myMap')::boolean else my_map end,$b$)
  ) as v (n, was, now) order by n loop
    def := pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure);
    -- Already changed (this ran before). Line endings don't count, so it doesn't matter how it was pasted.
    continue when strpos(replace(def, E'\r', ''), replace(c.now, E'\r', '')) > 0;
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> 1 then
      raise exception 'Change % to ship_game didn''t find its line (found % times). Nothing was changed.', c.n, times;
    end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;
revoke all on function public.ship_game(public.drafts) from public, anon, authenticated;

-- 2. The maps ---------------------------------------------------------------------------------------------------------
-- layout: { "base": "<a map Block's key, drawn faintly under the grid>", "pins": [...] }, base only when there is one.
-- A pin:  { "x": 0 to 100, "y": 0 to 100, "card": "<entry's id>" or "block": "<Block's key>", "label": "<optional>" }
create table if not exists public.player_maps (
  id         uuid primary key default gen_random_uuid(),   -- the shared link's address
  game_id    text not null references public.games (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  layout     jsonb not null default '{"pins": []}'::jsonb,
  shared     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, game_id)
);
create index if not exists player_maps_game_id_fk_idx on public.player_maps (game_id);

alter table public.player_maps enable row level security;
revoke all on public.player_maps from public, anon, authenticated;
grant select on public.player_maps to authenticated;
drop policy if exists "read own map" on public.player_maps;
create policy "read own map" on public.player_maps for select to authenticated using (profile_id = auth.uid());

-- Only the functions below write here, but if that ever changes, the date can't be made up (20261111130000).
drop trigger if exists a0_created_at_now on public.player_maps;
create trigger a0_created_at_now before insert or update on public.player_maps
  for each row execute function public.created_at_now();

-- 3. Saving: the whole map at once, replacing what was there. Returns when. -------------------------------------------
create or replace function public.save_my_map(g text, p jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  me    uuid := auth.uid();
  pin   jsonb;
  one   jsonb;
  words text;
  under text;
  built jsonb := '[]'::jsonb;
  at    timestamptz := now();
begin
  if me is null then raise exception 'Sign in to save your map.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.games x where x.id = g and x.my_map and x.status <> 'archived') then
    raise exception 'My map isn''t on for this game.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'pins') is distinct from 'array' or octet_length(p::text) > 60000 then
    raise exception 'That isn''t a map.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p -> 'pins') > 200 then
    raise exception 'Your map is full: 200 pins at most.' using errcode = 'P0001';
  end if;
  -- Counted before the pins are looked at, so checking them can't be made to run without end.
  if not public.count_write('my_map', me, 600, interval '1 hour') then
    raise exception 'Slow down a little: your map will save in a while.' using errcode = 'P0001';
  end if;

  -- Each pin is rebuilt from checked parts only, in the player's order, so nothing else can be stored.
  for pin in select x from jsonb_array_elements(p -> 'pins') with ordinality t(x, o) order by o loop
    if jsonb_typeof(pin) is distinct from 'object' or jsonb_typeof(pin -> 'x') is distinct from 'number' or jsonb_typeof(pin -> 'y') is distinct from 'number' then
      raise exception 'One of those pins has no spot on the map.' using errcode = 'P0001';
    end if;
    if (pin ->> 'x')::numeric not between 0 and 100 or (pin ->> 'y')::numeric not between 0 and 100 then
      raise exception 'One of those pins is off the map.' using errcode = 'P0001';
    end if;
    one := jsonb_build_object('x', round((pin ->> 'x')::numeric, 1), 'y', round((pin ->> 'y')::numeric, 1));

    -- An entry, or a whole Block: one of the two.
    if (pin ? 'card') = (pin ? 'block') then
      raise exception 'A pin is one entry or one Block of this game.' using errcode = 'P0001';
    elsif pin ? 'card' then
      if coalesce(pin ->> 'card', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
      end if;
      one := one || jsonb_build_object('card', lower(pin ->> 'card'));
    else
      if coalesce(pin ->> 'block', '') !~ '^[a-z0-9-]{2,48}$' then
        raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
      end if;
      one := one || jsonb_build_object('block', pin ->> 'block');
    end if;

    if jsonb_typeof(pin -> 'label') not in ('string', 'null') then raise exception 'A label is a few words.' using errcode = 'P0001'; end if;
    words := btrim(regexp_replace(coalesce(pin ->> 'label', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
    if char_length(words) > 40 then raise exception 'A label is 40 characters at most.' using errcode = 'P0001'; end if;
    if words <> '' then one := one || jsonb_build_object('label', words); end if;
    built := built || jsonb_build_array(one);
  end loop;

  -- Only now, with every id's shape checked, are they looked up: all in this game.
  if exists (select 1 from jsonb_array_elements(built) x where x ? 'card'
             and not exists (select 1 from public.cards c where c.id = (x ->> 'card')::uuid and c.game_id = g))
     or exists (select 1 from jsonb_array_elements(built) x where x ? 'block'
             and not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = x ->> 'block')) then
    raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
  end if;

  -- The faint picture under the grid: one of the game's map Blocks that has one. Anything else is the plain grid, so a
  -- map picture that's taken away later never stops a player from saving.
  select b.block_key into under from public.game_blocks b
  where b.game_id = g and b.block_key = p ->> 'base' and b.look = 'map' and jsonb_typeof(b.map) = 'object';

  -- Saving keeps the map shared or private, as it was: a link shows the newest.
  insert into public.player_maps (game_id, profile_id, layout, updated_at)
  values (g, me, jsonb_strip_nulls(jsonb_build_object('base', under, 'pins', built)), at)
  on conflict (profile_id, game_id) do update set layout = excluded.layout, updated_at = excluded.updated_at;
  return at;
end $$;
revoke all on function public.save_my_map(text, jsonb) from public, anon;
grant execute on function public.save_my_map(text, jsonb) to authenticated;

-- 4. Sharing your own, or stopping. Returns the map's id, for its link. -----------------------------------------------
create or replace function public.share_my_map(g text, on_off boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); made uuid;
begin
  if me is null then raise exception 'Sign in to share your map.' using errcode = 'P0001'; end if;
  if coalesce(on_off, false) then
    if not exists (select 1 from public.games x where x.id = g and x.my_map and x.status <> 'archived') then
      raise exception 'My map isn''t on for this game.' using errcode = 'P0001';
    end if;
    perform public.stop_if_muted(g);
    -- Only turning it on is counted, so nobody is ever kept from making theirs private.
    if not public.count_write('my_map_share', me, 60, interval '1 hour') then
      raise exception 'Slow down a little: try sharing again in a while.' using errcode = 'P0001';
    end if;
  end if;
  update public.player_maps m set shared = coalesce(on_off, false) where m.game_id = g and m.profile_id = me returning m.id into made;
  if made is null then raise exception 'Put a pin on your map first.' using errcode = 'P0001'; end if;
  return made;
end $$;
revoke all on function public.share_my_map(text, boolean) from public, anon;
grant execute on function public.share_my_map(text, boolean) to authenticated;

-- 5. Someone else's shared map, by its link. Nothing at all for one that's private, gone, or in a game with My map off, -------
-- so a link never tells which. No labels (see the top).
create or replace function public.shared_map(p_map uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id, 'game', m.game_id, 'updated_at', m.updated_at, 'base', m.layout -> 'base',
    'maker', coalesce(nullif(btrim(p.display_name), ''), p.username),
    'pins', coalesce((select jsonb_agg(x - 'label' order by o) from jsonb_array_elements(m.layout -> 'pins') with ordinality t(x, o)), '[]'::jsonb))
  from public.player_maps m
  join public.games g on g.id = m.game_id and g.my_map and g.status <> 'archived'
  join public.profiles p on p.id = m.profile_id
  where m.id = p_map and m.shared
$$;
revoke all on function public.shared_map(uuid) from public;
-- Signed out too: that's the point of a link.
grant execute on function public.shared_map(uuid) to anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  not has_column_privilege('anon', 'public.games', 'my_map', 'update')
    and has_column_privilege('authenticated', 'public.games', 'my_map', 'update')                              as moderators_can_switch_it,
  has_column_privilege('anon', 'public.games', 'my_map', 'select')                                             as visitors_can_read_the_setting,
  position('my_map       = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0   as suggested_switches_publish,
  position('default_skin = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0
    and position('rename_pages' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0    as other_settings_still_publish,
  not has_function_privilege('authenticated', 'public.ship_game(public.drafts)', 'execute')                    as publishing_stays_inside,
  (select relrowsecurity from pg_class where oid = 'public.player_maps'::regclass)
    and (select count(*) = 1 from pg_policies where schemaname = 'public' and tablename = 'player_maps')       as only_the_owner_reads,
  not has_table_privilege('anon', 'public.player_maps', 'select')
    and not has_table_privilege('authenticated', 'public.player_maps', 'insert')
    and not has_table_privilege('authenticated', 'public.player_maps', 'update')
    and not has_table_privilege('authenticated', 'public.player_maps', 'delete')                               as nobody_writes_directly,
  has_function_privilege('authenticated', 'public.save_my_map(text, jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.share_my_map(text, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.save_my_map(text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.share_my_map(text, boolean)', 'execute')                    as saving_is_signed_in_only,
  has_function_privilege('anon', 'public.shared_map(uuid)', 'execute')                                         as links_open_signed_out;
