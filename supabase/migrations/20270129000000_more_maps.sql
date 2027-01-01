-- More maps (Build 80b-1, 2027-01-01; docs/blocks/world.md, "Several maps"): Map in Add Block, and several maps in one Block.
-- Run after 20270126000000_rights_form_after.sql, BEFORE the site that goes with it is pushed. Safe to run twice. It doesn't matter whether
-- 20270128000000 (report reasons) has run: it changes other things.
-- Running it changes nothing anyone sees: the new column starts empty, no row is rewritten and no pin moves. The site as it is now works after it.
--
-- What it changes:
-- 1. game_blocks.maps (new): a Block's maps after its first, at most 7, 400 KB together. Each is what `map` is, with an id that never changes
--    and a name. `map` stays the first one. Same rights as the rest of a Block's setup: everyone reads it, the game's moderators save it,
--    anyone else signed in suggests it.
-- 2. game_blocks_maps_ok (new, a trigger): the limits above, for every writer. A map with places on it can't be taken out, and the first map
--    can't go while there are others. It runs only when `map` or `maps` is being saved.
-- 3. clean_map (new, only publishing uses it): the checks of a map picture, moved out of ship_setup as they were. New in it: a name.
-- 4. ship_setup (publishes a Block setup Draft): "mapId" beside "map" says which of the maps it's about (none: the first, as today). A new id adds
--    a map; "map": null with an id takes that map out. So a Draft holds one map, as now, and two builders can change two maps at once.
-- 5. ship_structure (publishes a new Block): a Collection with the "map" look, which is what Add Block will send for Map. No other Collection.
-- 6. save_my_map (a player's own pins): a pin over a map Block may say which of its maps, "map". None means the first.
-- 7. save_party_plan (backlog 37): a party isn't refused any more for gear in a slot the Planner no longer has. That gear is accepted only when the
--    player's own saved party (this Planner, this route, the same member) already has that slot, and only items already saved in it: it can stay or
--    shrink, never grow, and a slot nobody saved is refused as before. Class steps are accepted while the Planner has no Classes Block, with the
--    checks they had (12 at most, one a tier, each an entry of this game whose own tags hold that tier). New: a whole party is 300 KB at most.
--
-- A community pin is the `spot` of its entry, { "x", "y" }. It may now hold "map" too; entries are free-form, so that needs nothing here.
-- 4 to 7 change a few lines inside the functions as they are in the database now (as 20270106000000_setup_defaults.sql did). Each line must be there
-- exactly once, or it stops and nothing at all is changed. If an older migration that makes one of them is ever run again, run this one after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_blocks' and column_name = 'default_view')
     or position('"sheets": true' in pg_get_functiondef('public.ship_structure(public.drafts)'::regprocedure)) = 0
     or to_regprocedure('public.my_map_on(text)') is null then
    raise exception 'Run the older migrations first (20270106000000, 20270108000000 and 20270114000000).';
  end if;
end $$;

-- 1. The maps after the first ------------------------------------------------------------------------------------------
-- [{ "id": "m-1a2b3c", "name": "The cave", "picture": ..., and the rest of what `map` holds }], in the order they show.
alter table public.game_blocks add column if not exists maps jsonb;

-- 2. What holds for every writer ----------------------------------------------------------------------------------------
-- Who may write is the table's own rule (its game's moderators) or the publishing functions. This reads every entry of the Block, whoever asks.
create or replace function public.game_blocks_maps_ok() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gone text;
begin
  if new.maps = 'null'::jsonb or new.maps = '[]'::jsonb then new.maps := null; end if;
  if new.maps is not null then
    if jsonb_typeof(new.maps) <> 'array' then raise exception 'Those aren''t maps.'; end if;
    if jsonb_array_length(new.maps) > 7 then raise exception 'A Block has 8 maps at most.'; end if;
    if octet_length(new.maps::text) > 400000 then raise exception 'The maps of % are too big together. Take out some labels or zones.', new.title; end if;
    if exists (select 1 from jsonb_array_elements(new.maps) x
               where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') !~ '^[a-z0-9-]{1,40}$'
                  or jsonb_typeof(x -> 'name') is distinct from 'string' or char_length(btrim(x ->> 'name')) not between 1 and 40
                  or jsonb_typeof(x -> 'picture') is distinct from 'string') then
      raise exception 'Each map after the first needs an id, a name of 40 characters or fewer, and a picture.';
    end if;
    if (select count(distinct x ->> 'id') from jsonb_array_elements(new.maps) x) <> jsonb_array_length(new.maps) then
      raise exception 'Two maps of % have the same id.', new.title;
    end if;
    if new.look is distinct from 'map' or jsonb_typeof(new.map) is distinct from 'object' then
      raise exception '% needs its first map before it can have others.', new.title;
    end if;
  end if;
  -- A map that goes, with places still on it: their pins would be on nothing.
  if tg_op = 'UPDATE' and jsonb_typeof(old.maps) = 'array' then
    select o ->> 'name' into gone
    from jsonb_array_elements(old.maps) o
    where not exists (select 1 from jsonb_array_elements(coalesce(new.maps, '[]'::jsonb)) n where n ->> 'id' = o ->> 'id')
      and exists (select 1 from public.cards c join public.card_pointers p on p.card_id = c.id join public.card_revisions r on r.id = p.revision_id
                  where c.game_id = new.game_id and c.block_key = new.block_key and r.content -> 'spot' ->> 'map' = o ->> 'id')
    limit 1;
    if gone is not null then raise exception '% has places on it. Move them to another map first, or take them off.', gone; end if;
  end if;
  return new;
end $$;
revoke all on function public.game_blocks_maps_ok() from public, anon, authenticated;
drop trigger if exists game_blocks_maps_ok on public.game_blocks;
create trigger game_blocks_maps_ok before insert or update of map, maps on public.game_blocks
  for each row execute function public.game_blocks_maps_ok();

-- 3. One map, checked and rebuilt --------------------------------------------------------------------------------------
-- Moved here from ship_setup as it was; `name` is the only new part. g: the game. author: who sent it, whose uploads it may use.
create or replace function public.clean_map(g text, author uuid, m jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pic      text;
  label    text;
  credit   text;
  w        int;
  h        int;
  cr       jsonb;
  crop_x   numeric;
  crop_y   numeric;
  crop_w   numeric;
  crop_h   numeric;
  crop_turn int;
  sg       jsonb;
  spic     text;
  sw       int;
  sh       int;
  sc       jsonb;
  lb       jsonb;
  zn       jsonb;
  ps       jsonb;
  colors   text[] := array['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'brown', 'gray', 'black', 'white',
                           'ink', 'paper', 'berry', 'sun', 'plum', 'sky', 'leaf', 'indigo', 'slate'];
  uuid_re  text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
begin
  pic := m ->> 'picture';
  if jsonb_typeof(m) <> 'object' or pic is null
     or pic !~ ('^' || regexp_replace(g, '([^a-z0-9-])', '', 'g') || '/' || uuid_re || '/' || uuid_re || '\.(webp|jpg|gif|png)$')
     or split_part(pic, '/', 1) <> g then
    raise exception 'That map picture isn''t one of ours.';
  end if;
  if split_part(pic, '/', 2) <> author::text and not exists (select 1 from public.moderators where game_id = g and profile_id::text = split_part(pic, '/', 2)) then
    raise exception 'That map picture was uploaded by someone else.';
  end if;
  if jsonb_typeof(m -> 'w') <> 'number' or jsonb_typeof(m -> 'h') <> 'number' then raise exception 'The map picture needs its size.'; end if;
  w := least(20000, greatest(1, round((m ->> 'w')::numeric)))::int;
  h := least(20000, greatest(1, round((m ->> 'h')::numeric)))::int;
  credit := left(btrim(regexp_replace(coalesce(m ->> 'credit', ''), '\s+', ' ', 'g')), 80);
  -- Its name in the row of maps (2026-12-31): the first map may have none.
  label := btrim(left(btrim(regexp_replace(coalesce(m ->> 'name', ''), '[[:space:][:cntrl:]]+', ' ', 'g')), 40));
  -- Its framing (the part that shows, in percent of the picture, and a quarter turn), kept sensible as
  -- cleanCrop in src/lib/world-map.ts does. The whole picture, not turned, is no framing.
  cr := m -> 'crop';
  if jsonb_typeof(cr) = 'object' then
    crop_x := least(95, greatest(0, coalesce(case when jsonb_typeof(cr -> 'x') = 'number' then (cr ->> 'x')::numeric end, 0)));
    crop_y := least(95, greatest(0, coalesce(case when jsonb_typeof(cr -> 'y') = 'number' then (cr ->> 'y')::numeric end, 0)));
    crop_w := least(100 - crop_x, greatest(5, coalesce(case when jsonb_typeof(cr -> 'w') = 'number' then (cr ->> 'w')::numeric end, 100)));
    crop_h := least(100 - crop_y, greatest(5, coalesce(case when jsonb_typeof(cr -> 'h') = 'number' then (cr ->> 'h')::numeric end, 100)));
    crop_turn := case when jsonb_typeof(cr -> 'turn') = 'number' and (cr ->> 'turn')::numeric in (90, 180, 270) then (cr ->> 'turn')::numeric::int else 0 end;
    if crop_x = 0 and crop_y = 0 and crop_w = 100 and crop_h = 100 and crop_turn = 0 then cr := null;
    else
      cr := jsonb_build_object('x', round(crop_x, 1), 'y', round(crop_y, 1), 'w', round(crop_w, 1), 'h', round(crop_h, 1))
        || case when crop_turn <> 0 then jsonb_build_object('turn', crop_turn) else '{}'::jsonb end;
    end if;
  else cr := null;
  end if;

  -- Straightening (cleanStraight in src/lib/world-map.ts): the flat copy is a picture like the map's own, and
  -- four corners inside the picture. A twisted shape isn't refused here; the app reads it as no straightening.
  sg := m -> 'straight';
  if jsonb_typeof(sg) = 'object' then
    spic := sg ->> 'picture';
    if spic is null
       or spic !~ ('^' || regexp_replace(g, '([^a-z0-9-])', '', 'g') || '/' || uuid_re || '/' || uuid_re || '\.(webp|jpg|gif|png)$')
       or split_part(spic, '/', 1) <> g then
      raise exception 'That straightened map isn''t one of ours.';
    end if;
    if split_part(spic, '/', 2) <> author::text and not exists (select 1 from public.moderators where game_id = g and profile_id::text = split_part(spic, '/', 2)) then
      raise exception 'That straightened map was uploaded by someone else.';
    end if;
    if jsonb_typeof(sg -> 'w') <> 'number' or jsonb_typeof(sg -> 'h') <> 'number' then raise exception 'The straightened map needs its size.'; end if;
    sw := least(20000, greatest(1, round((sg ->> 'w')::numeric)))::int;
    sh := least(20000, greatest(1, round((sg ->> 'h')::numeric)))::int;
    if jsonb_typeof(sg -> 'corners') <> 'array' or jsonb_array_length(sg -> 'corners') <> 4 then
      raise exception 'Straightening needs the map''s four corners.';
    end if;
    select jsonb_agg(jsonb_build_object('x', round(least(100, greatest(0, (c ->> 'x')::numeric)), 1), 'y', round(least(100, greatest(0, (c ->> 'y')::numeric)), 1)) order by i)
    into sc
    from jsonb_array_elements(sg -> 'corners') with ordinality as t(c, i)
    where jsonb_typeof(c) = 'object' and jsonb_typeof(c -> 'x') = 'number' and jsonb_typeof(c -> 'y') = 'number';
    if coalesce(jsonb_array_length(sc), 0) <> 4 then raise exception 'Straightening needs the map''s four corners.'; end if;
    sg := jsonb_build_object('corners', sc, 'picture', spic, 'w', sw, 'h', sh);
  else sg := null;
  end if;

  -- Labels (cleanLabels): an id, words, a spot inside the picture, a size, an angle, a color, and its own font,
  -- effect and capitals.
  lb := m -> 'labels';
  if jsonb_typeof(lb) = 'array' then
    if jsonb_array_length(lb) > 200 then raise exception 'A map has 200 labels at most.'; end if;
    select coalesce(jsonb_agg(
             jsonb_build_object('id', l ->> 'id', 'text', left(btrim(regexp_replace(l ->> 'text', '\s+', ' ', 'g')), 60),
                                'x', round(least(100, greatest(0, (l ->> 'x')::numeric)), 1), 'y', round(least(100, greatest(0, (l ->> 'y')::numeric)), 1),
                                'size', case when l ->> 'size' in ('xs', 's', 'l', 'xl') then l ->> 'size' else 'm' end)
             || case when jsonb_typeof(l -> 'angle') = 'number' and round((l ->> 'angle')::numeric) <> 0
                     then jsonb_build_object('angle', least(180, greatest(-180, round((l ->> 'angle')::numeric)))::int) else '{}'::jsonb end
             || case when l ->> 'color' = any(colors) then jsonb_build_object('color', l ->> 'color') else '{}'::jsonb end
             || case when l ->> 'font' in ('clean', 'classic', 'fantasy', 'pixel') then jsonb_build_object('font', l ->> 'font') else '{}'::jsonb end
             || case when l ->> 'effect' in ('shadow', 'glow', 'none') then jsonb_build_object('effect', l ->> 'effect') else '{}'::jsonb end
             || case when l -> 'caps' = 'true'::jsonb then jsonb_build_object('caps', true) else '{}'::jsonb end
           order by i), '[]'::jsonb)
    into lb
    from jsonb_array_elements(lb) with ordinality as t(l, i)
    where jsonb_typeof(l) = 'object' and coalesce(l ->> 'id', '') ~ '^[a-z0-9-]{1,40}$'
      and jsonb_typeof(l -> 'text') = 'string' and btrim(l ->> 'text') <> ''
      and jsonb_typeof(l -> 'x') = 'number' and jsonb_typeof(l -> 'y') = 'number';
    if (select count(distinct x ->> 'id') from jsonb_array_elements(lb) x) <> jsonb_array_length(lb) then
      raise exception 'Two labels on the map have the same id. Open Map and send it again.';
    end if;
    if jsonb_array_length(lb) = 0 then lb := null; end if;
  else lb := null;
  end if;

  -- Zones (cleanZones): an id, a name, 3 to 300 points inside the picture, a color, and an entry it's about.
  zn := m -> 'zones';
  if jsonb_typeof(zn) = 'array' then
    if jsonb_array_length(zn) > 60 then raise exception 'A map has 60 zones at most.'; end if;
    with z as (
      select i, x,
        (select jsonb_agg(jsonb_build_object('x', round(least(100, greatest(0, (q ->> 'x')::numeric)), 1), 'y', round(least(100, greatest(0, (q ->> 'y')::numeric)), 1)) order by j)
         from jsonb_array_elements(x -> 'points') with ordinality as u(q, j)
         where j <= 300 and jsonb_typeof(q) = 'object' and jsonb_typeof(q -> 'x') = 'number' and jsonb_typeof(q -> 'y') = 'number') as pts,
        (select b.page_key from public.game_blocks b join public.cards c on c.game_id = b.game_id and c.block_key = b.block_key
         where b.game_id = g and b.page_key is not null and b.block_key = x -> 'link' ->> 'block' and c.slug = x -> 'link' ->> 'entry') as page
      from jsonb_array_elements(zn) with ordinality as t(x, i)
      where jsonb_typeof(x) = 'object' and coalesce(x ->> 'id', '') ~ '^[a-z0-9-]{1,40}$'
        and jsonb_typeof(x -> 'name') = 'string' and btrim(x ->> 'name') <> '' and jsonb_typeof(x -> 'points') = 'array'
    )
    select coalesce(jsonb_agg(
             jsonb_build_object('id', x ->> 'id', 'name', left(btrim(regexp_replace(x ->> 'name', '\s+', ' ', 'g')), 60), 'points', pts)
             || case when x ->> 'color' = any(colors) then jsonb_build_object('color', x ->> 'color') else '{}'::jsonb end
             || case when page is not null then jsonb_build_object('link', jsonb_build_object('page', page, 'block', x -> 'link' ->> 'block', 'entry', x -> 'link' ->> 'entry')) else '{}'::jsonb end
           order by i), '[]'::jsonb)
    into zn
    from z where coalesce(jsonb_array_length(pts), 0) >= 3;
    if (select count(distinct x ->> 'id') from jsonb_array_elements(zn) x) <> jsonb_array_length(zn) then
      raise exception 'Two zones on the map have the same id. Open Map and send it again.';
    end if;
    if jsonb_array_length(zn) = 0 then zn := null; end if;
  else zn := null;
  end if;

  -- The pin look (cleanPinStyle): a palette color and a size; yellow at medium is no pin look.
  ps := m -> 'pinStyle';
  if jsonb_typeof(ps) = 'object' then
    ps := case when ps ->> 'color' = any(colors) and ps ->> 'color' not in ('yellow', 'sun') then jsonb_build_object('color', ps ->> 'color') else '{}'::jsonb end
       || case when ps ->> 'size' in ('s', 'l') then jsonb_build_object('size', ps ->> 'size') else '{}'::jsonb end;
    if ps = '{}'::jsonb then ps := null; end if;
  else ps := null;
  end if;

  return jsonb_build_object('picture', pic, 'w', w, 'h', h) || case when label <> '' then jsonb_build_object('name', label) else '{}'::jsonb end
    || case when credit <> '' then jsonb_build_object('credit', credit) else '{}'::jsonb end
    || case when sg is not null then jsonb_build_object('straight', sg) else '{}'::jsonb end
    || case when cr is not null then jsonb_build_object('crop', cr) else '{}'::jsonb end
    || case when lb is not null then jsonb_build_object('labels', lb) else '{}'::jsonb end
    || case when zn is not null then jsonb_build_object('zones', zn) else '{}'::jsonb end
    || case when ps is not null then jsonb_build_object('pinStyle', ps) else '{}'::jsonb end;
end $$;
revoke all on function public.clean_map(text, uuid, jsonb) from public, anon, authenticated;

-- 4. ship_setup: its map part now says which map, and uses clean_map -----------------------------------------------------
do $patch$
declare
  def  text := replace(pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure), E'\r', '');
  a    text := $a$    if coalesce(bef -> 'map', 'null'::jsonb) is distinct from coalesce(gb.map, 'null'::jsonb) then$a$;
  z    text := replace($z$      || case when ps is not null then jsonb_build_object('pinStyle', ps) else '{}'::jsonb end
    where game_id = d.game_id and block_key = d.block_key;
$z$, E'\r', '');
  part text;
begin
  -- Already changed (this ran before).
  if position('public.clean_map(' in def) > 0 then return; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 or (length(def) - length(replace(def, z, ''))) / length(z) <> 1 then
    raise exception 'The map part of ship_setup isn''t where it was. Nothing was changed.';
  end if;
  part := substr(def, strpos(def, a), strpos(def, z) + length(z) - strpos(def, a));
  -- The checks that moved are word for word the ones clean_map was made from, or a rule could be lost.
  if md5(part) <> '06efe6b5fab346312f147733614a45fe' then
    raise exception 'The map part of ship_setup isn''t as expected (%). Nothing was changed.', md5(part);
  end if;
  execute replace(def, part, replace($new$    -- Which map: the Block's first, or one of the others by its id (20270129000000_more_maps.sql).
    declare
      mid  text := s ->> 'mapId';
      was  jsonb;
      made jsonb;
    begin
      if s ? 'mapId' and coalesce(mid, '') !~ '^[a-z0-9-]{1,40}$' then raise exception 'That isn''t one of the Block''s maps.'; end if;
      was := case when mid is null then gb.map else (select x from jsonb_array_elements(coalesce(gb.maps, '[]'::jsonb)) x where x ->> 'id' = mid) end;
      if coalesce(bef -> 'map', 'null'::jsonb) is distinct from coalesce(was, 'null'::jsonb) then
        raise exception 'The map of % changed since this was sent. Open Map and send it again.', gb.title;
      end if;
      if mid is null then
        update public.game_blocks set map = public.clean_map(d.game_id, d.author_id, s -> 'map') where game_id = d.game_id and block_key = d.block_key;
      elsif s -> 'map' = 'null'::jsonb then
        if was is null then raise exception 'That map isn''t in % any more.', gb.title; end if;
        update public.game_blocks set maps = (select jsonb_agg(x order by i) from jsonb_array_elements(gb.maps) with ordinality t(x, i) where x ->> 'id' <> mid)
        where game_id = d.game_id and block_key = d.block_key;
      else
        made := jsonb_build_object('id', mid) || public.clean_map(d.game_id, d.author_id, s -> 'map');
        if not made ? 'name' then raise exception 'A map needs a name, so players can tell it from the others.'; end if;
        update public.game_blocks
        set maps = case when was is null then coalesce(gb.maps, '[]'::jsonb) || jsonb_build_array(made)
                        else (select jsonb_agg(case when x ->> 'id' = mid then made else x end order by i) from jsonb_array_elements(gb.maps) with ordinality t(x, i)) end
        where game_id = d.game_id and block_key = d.block_key;
      end if;
    end;
$new$, E'\r', ''));
end $patch$;

-- 5 to 7. The lines that change in the other three ----------------------------------------------------------------------
do $patch$
declare
  c     record;
  def   text;
  was   text;
  now_  text;
  times int;
begin
  for c in select * from (values
    -- ship_structure: a Collection, only with the map look, and the look saved.
    (1, 'public.ship_structure(public.drafts)', $a$  if btype is null or btype not in ('characters', 'items', 'classes', 'guide', 'tierlist', 'planner', 'checklist', 'timeline') then$a$,
$b$  if btype is null or (btype not in ('characters', 'items', 'classes', 'guide', 'tierlist', 'planner', 'checklist', 'timeline')
     and not (btype = 'collection' and coalesce(b ->> 'look', '') = 'map')) then$b$),
    (2, 'public.ship_structure(public.drafts)', $a$icon, intro, filters, by_route, tier_setup, plan_setup)$a$, $b$icon, intro, filters, by_route, tier_setup, plan_setup, look)$b$),
    (3, 'public.ship_structure(public.drafts)', $a$          tiers, plan);$a$, $b$          tiers, plan, case when btype = 'collection' then 'map' end);$b$),
    -- save_my_map: which of the Block's maps. Not looked up: a map taken away keeps its players' pins, so that never stops anyone from saving.
    (4, 'public.save_my_map(text, jsonb)', $a$      one := one || jsonb_build_object('on', pin ->> 'on');$a$,
$b$      one := one || jsonb_build_object('on', pin ->> 'on');
      if pin ? 'map' then
        if coalesce(pin ->> 'map', '') !~ '^[a-z0-9-]{1,40}$' then raise exception 'One of those pins isn''t on a map of this game.' using errcode = 'P0001'; end if;
        one := one || jsonb_build_object('map', pin ->> 'map');
      end if;$b$),
    -- save_party_plan: a slot that's gone, only as far as the player's saved party has it for this member (`kept`, read once in 11 and 12).
    -- Its shape is still checked, and each thing is still an entry of this game.
    (5, 'public.save_party_plan(text, text, text, jsonb)', $a$           or slot.sl is null$a$, 
$b$           or (slot.sl is null and not exists (
                select 1 from jsonb_array_elements(kept) o
                cross join lateral jsonb_array_elements(case when jsonb_typeof(o->'gear') = 'array' then o->'gear' else '[]'::jsonb end) w
                where o->>'card' = lower(m->>'card') and w->>'slot' = s->>'slot' and (w->'cards') @> (s->'cards')))$b$),
    (6, 'public.save_party_plan(text, text, text, jsonb)', $a$then (slot.sl->>'count')::numeric end, 1), 10), 0)$a$,
      $b$then (slot.sl->>'count')::numeric end, case when slot.sl is null then 10 else 1 end), 10), 0)$b$),
    (7, 'public.save_party_plan(text, text, text, jsonb)', $a$        join lateral (
          select sl from jsonb_array_elements(setup->'slots') sl where$a$,
$b$        left join lateral (
          select sl from jsonb_array_elements(case when jsonb_typeof(setup->'slots') = 'array' then setup->'slots' else '[]'::jsonb end) sl where$b$),
    (8, 'public.save_party_plan(text, text, text, jsonb)', $a$and c.game_id = g and c.block_key = slot.sl->>'from'$a$,
      $b$and c.game_id = g and (slot.sl is null or c.block_key = slot.sl->>'from')$b$),
    -- And class steps while no Classes Block is ticked: each still an entry of this game, whose own tags hold its tier.
    (9, 'public.save_party_plan(text, text, text, jsonb)', $a$jsonb_array_length(m->'classes') > 12
         or coalesce(setup->>'classes', '') = '' then$a$, $b$jsonb_array_length(m->'classes') > 12 then$b$),
    (10, 'public.save_party_plan(text, text, text, jsonb)', $a$and c.game_id = g and c.block_key = setup->>'classes'$a$,
      $b$and c.game_id = g and (coalesce(setup->>'classes', '') = '' or c.block_key = setup->>'classes')$b$),
    (11, 'public.save_party_plan(text, text, text, jsonb)', $a$  steps jsonb;
  gear jsonb;$a$, $b$  steps jsonb;
  kept jsonb;
  gear jsonb;$b$),
    (12, 'public.save_party_plan(text, text, text, jsonb)', $a$  -- Each member's build, checked piece by piece and rebuilt, in party order.$a$,
$b$  -- The party as the account has it now: the only place gear of a slot that's gone may come from.
  select plan->'party' into kept from public.party_plans where game_id = g and block_key = b and profile_id = me and route = coalesce(r, '');
  if jsonb_typeof(kept) is distinct from 'array' then kept := '[]'::jsonb; end if;

  -- Each member's build, checked piece by piece and rebuilt, in party order.$b$),
    -- A full party of 100, each with 5 class steps and 5 pieces of gear, is under 100 KB.
    (13, 'public.save_party_plan(text, text, text, jsonb)', $a$  -- Saved as a player goes, so the limit is generous$a$,
$b$  if octet_length(built::text) > 300000 then raise exception 'That party is too big to save. Take out some gear or class steps.' using errcode = 'P0001'; end if;

  -- Saved as a player goes, so the limit is generous$b$)
  ) as v (n, fn, was, now_) order by n loop
    -- Line endings don't count, so it doesn't matter how this or the older file was pasted.
    def  := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    was  := replace(c.was, E'\r', '');
    now_ := replace(c.now_, E'\r', '');
    continue when strpos(def, now_) > 0;
    times := (length(def) - length(replace(def, was, ''))) / length(was);
    if times <> 1 then
      raise exception 'Change % to % didn''t find its line (found % times). Nothing was changed.', c.n, c.fn, times;
    end if;
    execute replace(def, was, now_);
  end loop;
end $patch$;

-- Who may call them, as before: publishing only through ship_draft, and saving your own only signed in.
revoke all on function public.ship_setup(public.drafts)     from public, anon, authenticated;
revoke all on function public.ship_structure(public.drafts) from public, anon, authenticated;
revoke all on function public.save_my_map(text, jsonb)                 from public, anon;
revoke all on function public.save_party_plan(text, text, text, jsonb) from public, anon;
grant execute on function public.save_my_map(text, jsonb)                 to authenticated;
grant execute on function public.save_party_plan(text, text, text, jsonb) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  has_column_privilege('anon', 'public.game_blocks', 'maps', 'select') and has_column_privilege('authenticated', 'public.game_blocks', 'maps', 'select')  as visitors_can_read_maps,
  has_column_privilege('authenticated', 'public.game_blocks', 'maps', 'update')
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'game_blocks' and cmd in ('UPDATE', 'ALL') and qual not like '%is_moderator%')
                                                                                                            as only_moderators_save_them,
  exists (select 1 from pg_trigger where tgrelid = 'public.game_blocks'::regclass and tgname = 'game_blocks_maps_ok' and tgenabled = 'O')                  as the_limits_hold_for_everyone,
  position('public.clean_map(' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) > 0
    and position('crop_turn :=' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) = 0                                                as map_checks_moved,
  position('default_view = nullif' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) > 0                                           as the_rest_of_setup_is_there,
  position('then ''map'' end' in pg_get_functiondef('public.ship_structure(public.drafts)'::regprocedure)) > 0                                            as add_block_takes_a_map,
  position('pin ->> ''map''' in pg_get_functiondef('public.save_my_map(text, jsonb)'::regprocedure)) > 0                                                  as own_pins_say_which_map,
  position('jsonb_array_elements(kept)' in pg_get_functiondef('public.save_party_plan(text, text, text, jsonb)'::regprocedure)) > 0
    and position('into kept from public.party_plans' in pg_get_functiondef('public.save_party_plan(text, text, text, jsonb)'::regprocedure)) > 0         as gear_of_a_gone_slot_is_kept,
  position('octet_length(built::text) > 300000' in pg_get_functiondef('public.save_party_plan(text, text, text, jsonb)'::regprocedure)) > 0                as a_party_has_a_size_limit,
  position('coalesce(setup->>''classes'', '''') = '''' or c.block_key' in pg_get_functiondef('public.save_party_plan(text, text, text, jsonb)'::regprocedure)) > 0 as classes_are_kept_too,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['public.clean_map(text, uuid, jsonb)', 'public.ship_setup(public.drafts)',
      'public.ship_structure(public.drafts)', 'public.game_blocks_maps_ok()']) f where has_function_privilege(r, f, 'execute'))                            as publishing_stays_inside,
  has_function_privilege('authenticated', 'public.save_my_map(text, jsonb)', 'execute') and not has_function_privilege('anon', 'public.save_my_map(text, jsonb)', 'execute')
    and has_function_privilege('authenticated', 'public.save_party_plan(text, text, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.save_party_plan(text, text, text, jsonb)', 'execute')                                                   as saving_is_signed_in_only;
