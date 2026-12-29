-- Your own pins over the community's map (Build 57, 2026-12-29; docs/blocks/world.md, "Your pins"), in every game whose map has a
-- picture. My map (20270107000000) was for games where everyone's world is different; this is for the rest.
-- Run after 20270107000000_my_map.sql, BEFORE the site that goes with it is pushed. Safe to run twice.
-- Running it changes nothing anyone sees, no table, no setting and no saved map. If 20270107000000 is ever run again, run this after it.
--
-- What it changes, all inside My map's functions:
-- 1. my_map_on (new, only the other functions use it): a game can keep players' pins when My map is on, as before, OR when one of its map
--    Blocks has a picture. So there's nothing to switch on.
-- 2. save_my_map: two new things a pin can have. "note": the player's own words (80 characters) in place of an entry or a Block.
--    "on": which map Block it's over. Limits are as before: 200 pins a game (all its maps together), 600 saves an hour.
-- 3. share_my_map: the same, with the new rule for which games.
-- 4. shared_map: notes are left out of a shared map, as labels are: they're a player's own words, and nothing in the village can report
--    or take down words on a map yet. So a link still shows only the game's own entries and Blocks, where they are, and the maker's name.
-- Who may read, save and share is as before: only the owner reads the table, nobody writes to it directly.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.player_maps') is null or to_regprocedure('public.shared_map(uuid)') is null then
    raise exception 'Run 20270107000000_my_map.sql first.';
  end if;
end $$;

-- 1. Which games ------------------------------------------------------------------------------------------------------
create or replace function public.my_map_on(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.games x where x.id = g and x.status <> 'archived' and (x.my_map
    or exists (select 1 from public.game_blocks b where b.game_id = x.id and b.look = 'map' and coalesce(b.map ->> 'picture', '') <> '')))
$$;
revoke all on function public.my_map_on(text) from public, anon, authenticated;

-- 2. Saving: the whole map at once, replacing what was there. Returns when. -------------------------------------------
-- A pin: { "x": 0 to 100, "y": 0 to 100, one of "card": "<entry's id>", "block": "<Block's key>", "note": "<own words>",
--          "on": "<the map Block it's over>" (none: on My map's own grid), "label": "<optional>" (not with a note) }
-- Over a map, x and y are percent of its uploaded picture, as the community's pins are, so reframing the map moves neither.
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
  if not public.my_map_on(g) then
    raise exception 'My map isn''t on for this game.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'pins') is distinct from 'array' or octet_length(p::text) > 100000 then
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

    -- An entry, a whole Block, or a note: one of the three.
    if (pin ? 'card')::int + (pin ? 'block')::int + (pin ? 'note')::int <> 1 then
      raise exception 'A pin is one entry, one Block or one note.' using errcode = 'P0001';
    elsif pin ? 'card' then
      if coalesce(pin ->> 'card', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
      end if;
      one := one || jsonb_build_object('card', lower(pin ->> 'card'));
    elsif pin ? 'block' then
      if coalesce(pin ->> 'block', '') !~ '^[a-z0-9-]{2,48}$' then
        raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
      end if;
      one := one || jsonb_build_object('block', pin ->> 'block');
    else
      if jsonb_typeof(pin -> 'note') is distinct from 'string' then raise exception 'A note is a few words.' using errcode = 'P0001'; end if;
      words := btrim(regexp_replace(pin ->> 'note', '[[:space:][:cntrl:]]+', ' ', 'g'));
      if words = '' then raise exception 'A note needs a few words.' using errcode = 'P0001'; end if;
      if char_length(words) > 80 then raise exception 'A note is 80 characters at most.' using errcode = 'P0001'; end if;
      one := one || jsonb_build_object('note', words);
    end if;

    -- Which map it's over.
    if pin ? 'on' then
      if coalesce(pin ->> 'on', '') !~ '^[a-z0-9-]{2,48}$' then raise exception 'One of those pins isn''t on a map of this game.' using errcode = 'P0001'; end if;
      one := one || jsonb_build_object('on', pin ->> 'on');
    end if;

    -- A note is its own words: it has no label.
    if not pin ? 'note' then
      if jsonb_typeof(pin -> 'label') not in ('string', 'null') then raise exception 'A label is a few words.' using errcode = 'P0001'; end if;
      words := btrim(regexp_replace(coalesce(pin ->> 'label', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
      if char_length(words) > 40 then raise exception 'A label is 40 characters at most.' using errcode = 'P0001'; end if;
      if words <> '' then one := one || jsonb_build_object('label', words); end if;
    end if;
    built := built || jsonb_build_array(one);
  end loop;

  -- Only now, with every id's shape checked, are they looked up: all in this game.
  if exists (select 1 from jsonb_array_elements(built) x where x ? 'card'
             and not exists (select 1 from public.cards c where c.id = (x ->> 'card')::uuid and c.game_id = g))
     or exists (select 1 from jsonb_array_elements(built) x where x ? 'block'
             and not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = x ->> 'block')) then
    raise exception 'One of those pins isn''t in this game.' using errcode = 'P0001';
  end if;
  -- A map whose picture is taken away keeps its players' pins, so that never stops anyone from saving.
  if exists (select 1 from jsonb_array_elements(built) x where x ? 'on'
             and not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = x ->> 'on' and b.look = 'map')) then
    raise exception 'One of those pins isn''t on a map of this game.' using errcode = 'P0001';
  end if;

  -- The faint picture under My map's grid: one of the game's map Blocks that has one. Anything else is the plain grid.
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

-- 3. Sharing your own, or stopping. Returns the map's id, for its link. -----------------------------------------------
create or replace function public.share_my_map(g text, on_off boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); made uuid;
begin
  if me is null then raise exception 'Sign in to share your map.' using errcode = 'P0001'; end if;
  if coalesce(on_off, false) then
    if not public.my_map_on(g) then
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

-- 4. Someone else's shared map, by its link. Nothing at all for one that's private, gone, or in a game that has none now, -----
-- so a link never tells which. No labels and no notes (see the top).
create or replace function public.shared_map(p_map uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', m.id, 'game', m.game_id, 'updated_at', m.updated_at, 'base', m.layout -> 'base',
    'maker', coalesce(nullif(btrim(p.display_name), ''), p.username),
    'pins', coalesce((select jsonb_agg(x - 'label' order by o) from jsonb_array_elements(m.layout -> 'pins') with ordinality t(x, o)
                      where not x ? 'note'), '[]'::jsonb))
  from public.player_maps m
  join public.profiles p on p.id = m.profile_id
  where m.id = p_map and m.shared and public.my_map_on(m.game_id)
$$;
revoke all on function public.shared_map(uuid) from public;
-- Signed out too: that's the point of a link.
grant execute on function public.shared_map(uuid) to anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  position('my_map_on' in pg_get_functiondef('public.save_my_map(text, jsonb)'::regprocedure)) > 0
    and position('my_map_on' in pg_get_functiondef('public.share_my_map(text, boolean)'::regprocedure)) > 0
    and position('my_map_on' in pg_get_functiondef('public.shared_map(uuid)'::regprocedure)) > 0                as any_game_with_a_map_picture,
  position('80 characters' in pg_get_functiondef('public.save_my_map(text, jsonb)'::regprocedure)) > 0           as pins_can_be_notes,
  position('not x ? ''note''' in pg_get_functiondef('public.shared_map(uuid)'::regprocedure)) > 0                as notes_stay_private,
  not has_function_privilege('anon', 'public.my_map_on(text)', 'execute')
    and not has_function_privilege('authenticated', 'public.my_map_on(text)', 'execute')                         as the_new_one_stays_inside,
  has_function_privilege('authenticated', 'public.save_my_map(text, jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.share_my_map(text, boolean)', 'execute')
    and not has_function_privilege('anon', 'public.save_my_map(text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.share_my_map(text, boolean)', 'execute')                      as saving_is_signed_in_only,
  has_function_privilege('anon', 'public.shared_map(uuid)', 'execute')                                           as links_open_signed_out,
  (select count(*) = 1 from pg_policies where schemaname = 'public' and tablename = 'player_maps')
    and not has_table_privilege('anon', 'public.player_maps', 'select')
    and not has_table_privilege('authenticated', 'public.player_maps', 'insert')
    and not has_table_privilege('authenticated', 'public.player_maps', 'update')
    and not has_table_privilege('authenticated', 'public.player_maps', 'delete')                                 as only_the_owner_reads_nobody_writes_directly;
