-- Last changed by 20270129000000_more_maps.sql
-- Before that: 20270107000000_my_map.sql, 20270108000000_map_overlay.sql
CREATE OR REPLACE FUNCTION public.save_my_map(g text, p jsonb)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      if pin ? 'map' then
        if coalesce(pin ->> 'map', '') !~ '^[a-z0-9-]{1,40}$' then raise exception 'One of those pins isn''t on a map of this game.' using errcode = 'P0001'; end if;
        one := one || jsonb_build_object('map', pin ->> 'map');
      end if;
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
end $function$;
