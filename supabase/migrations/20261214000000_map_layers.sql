-- Straightening, labels and zones on a map (docs/blocks/world.md, "Straightening, labels and zones"). A Places Block's
-- map can now be straightened (a map photographed at a slant, made flat from its four corners; the flat copy is
-- kept beside the untouched original), and carry two more layers: labels (words at a spot) and zones (named areas
-- with an outline, optionally about an entry). All of it lives in the Block's map, beside the framing:
--   map.straight { corners: four {x, y} in percent of the upload, picture: the flat copy's path, w, h }
--   map.labels   [{ id, text, x, y, size: xs|s|m|l|xl, angle?, color?, font?, effect?, caps? }]   up to 200
--   map.zones    [{ id, name, points: [{x, y}] (3 to 80), color?, link?: { page, block, entry } }]   up to 60
--   map.pinStyle { color?, size?: s|l }: how the map's pins look (yellow and medium when unset)
-- Colors come from the map palette (MAP_PALETTE in world-map.ts: red, orange, yellow, ...); the first names (ink,
-- paper and the Page colors) are still accepted, and the app reads each as its nearest palette color.
-- Moderators already save the map directly (the app reads it through mapOf in src/lib/world-map.ts, which tidies
-- it). This keeps all three when a Builder's map Draft is published: ship_setup rebuilt the map from the parts it
-- knew, so they were dropped. Each is tidied the way mapOf does: the flat copy must be one of ours, uploaded by
-- the Draft's author or a moderator, like the picture; words are trimmed to 60 characters; spots are kept inside
-- the picture; colors come from a fixed list; a zone's link must name an entry of this game, and its Page is
-- taken from where that entry's Block really is.
--
-- Run order: after 20261213000000_map_framing.sql. Safe to run twice. It replaces ship_setup with the same
-- function as 20261213000000_map_framing.sql plus these three. If that one (or 20261127000000, 20261128000000 or
-- 20261129000000) is ever run again after this one, run this one again too (otherwise a map Draft's
-- straightening, labels and zones are dropped when it's published; nothing else breaks).

create or replace function public.ship_setup(d public.drafts) returns void
language plpgsql security definer set search_path = public as $$
declare
  s        jsonb := coalesce(d.content -> 'setup', '{}'::jsonb);
  bef      jsonb := coalesce(d.content -> 'before', '{}'::jsonb);
  gb       public.game_blocks;
  f        jsonb;
  ch       jsonb;
  st       jsonb;
  seen     text[] := '{}';
  k        text;
  p        jsonb;
  plan     jsonb;
  slots    jsonb := '[]'::jsonb;
  slot     jsonb;
  vals     jsonb;
  unlock   jsonb;
  size     int;
  cnt      int;
  m        jsonb;
  pic      text;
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
  nt       text;
begin
  select * into gb from public.game_blocks where game_id = d.game_id and block_key = d.block_key for update;
  if gb.block_key is null then raise exception 'The Block this setup was for isn''t in the app any more.'; end if;
  if octet_length(d.content::text) > 200000 then raise exception 'That setup is too big to send.'; end if;
  if not (s ? 'fields' or s ? 'plan' or s ? 'map' or s ? 'type') then raise exception 'This Draft has no setup in it.'; end if;

  -- A new type for a Block with nothing in it yet (Ocarina's Items was a Collection). On its own: the
  -- Block is set up for its new type afterwards. Its old type's fields and look go; its name, symbol,
  -- line, Page and place stay.
  if s ? 'type' then
    if (s - 'type') <> '{}'::jsonb then raise exception 'Change the type on its own, then set it up.'; end if;
    nt := s ->> 'type';
    if nt is null or nt not in ('characters', 'items', 'classes', 'guide', 'checklist', 'timeline') then
      raise exception 'That Block type can''t be chosen here.';
    end if;
    if gb.type not in ('collection', 'characters', 'items', 'classes', 'guide', 'checklist', 'timeline') then
      raise exception 'A Tier list''s or Planner''s type can''t be changed.';
    end if;
    if coalesce(gb.look, '') = 'map' then raise exception 'A map Block keeps its type: Places on a map are their own kind of Block.'; end if;
    if coalesce(bef ->> 'type', '') <> gb.type then
      raise exception 'The type of % changed since this was sent. Open it and send it again.', gb.title;
    end if;
    if nt = gb.type then raise exception '% is already that type.', gb.title; end if;
    if exists (select 1 from public.cards c join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
               where c.game_id = d.game_id and c.block_key = d.block_key) then
      raise exception 'Only a Block with nothing in it yet can change its type, and % has entries.', gb.title;
    end if;
    if exists (select 1 from public.game_blocks o where o.game_id = d.game_id and o.block_key <> d.block_key and (
                 o.tier_setup ->> 'ranks' = d.block_key or o.plan_setup ->> 'roster' = d.block_key or o.plan_setup ->> 'classes' = d.block_key
                 or coalesce(o.plan_setup -> 'slots', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('from', d.block_key)))) then
      raise exception 'A Tier list or Planner uses %, so its type can''t change.', gb.title;
    end if;
    update public.game_blocks
    set type = nt, fields = null, stats = null, look = null, tier_setup = null, plan_setup = null,
        filters = case nt when 'characters' then array['Role or class'] when 'items' then array['Type'] when 'classes' then array['Tier'] else '{}'::text[] end,
        by_route = by_route and nt <> 'guide'
    where game_id = d.game_id and block_key = d.block_key;
  end if;

  -- A Block's fields (Set up), and its stats.
  if s ? 'fields' then
    if gb.type not in ('characters', 'items', 'classes', 'guide', 'checklist', 'timeline') then raise exception 'That Block isn''t set up by fields.'; end if;
    if coalesce(bef -> 'fields', 'null'::jsonb) is distinct from coalesce(gb.fields, 'null'::jsonb)
       or coalesce(bef -> 'stats', 'null'::jsonb) is distinct from coalesce(gb.stats, 'null'::jsonb) then
      raise exception 'The setup of % changed since this was sent. Open Set up and send it again.', gb.title;
    end if;
    if jsonb_typeof(s -> 'fields') <> 'array' or jsonb_array_length(s -> 'fields') > 60 then
      raise exception 'A Block has 60 fields at most.';
    end if;
    for f in select * from jsonb_array_elements(s -> 'fields') loop
      if jsonb_typeof(f) <> 'object' or jsonb_typeof(f -> 'key') <> 'string' or jsonb_typeof(f -> 'label') <> 'string' then
        raise exception 'Every field needs a name.';
      end if;
      k := lower(f ->> 'key');
      if char_length(f ->> 'key') not between 1 and 120 or char_length(btrim(f ->> 'label')) not between 1 and 60 then
        raise exception 'Every field needs a name of 60 characters or fewer.';
      end if;
      if k = any(seen) then raise exception 'Two fields have the same name: %.', f ->> 'label'; end if;
      seen := seen || k;
      if coalesce(f ->> 'kind', '') not in ('text', 'number', 'tag', 'place', 'when', 'chart', 'list', 'links', 'longtext',
                                           'yesno', 'playable', 'steps', 'writeup', 'tier') then
        raise exception 'The field % has a kind we don''t know.', f ->> 'label';
      end if;
      if nullif(f ->> 'to', '') is not null and not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = f ->> 'to') then
        raise exception 'The field % links to a Block that isn''t in this game.', f ->> 'label';
      end if;
      if f ? 'choices' then
        if jsonb_typeof(f -> 'choices') <> 'array' or jsonb_array_length(f -> 'choices') > 60 then
          raise exception 'A list of choices has 60 at most.';
        end if;
        for ch in select * from jsonb_array_elements(f -> 'choices') loop
          if jsonb_typeof(ch -> 'name') <> 'string' or char_length(ch ->> 'name') not between 1 and 60 or char_length(coalesce(ch ->> 'about', '')) > 600 then
            raise exception 'Each choice for % needs a name of 60 characters or fewer.', f ->> 'label';
          end if;
        end loop;
      end if;
      if f ? 'stats' and (jsonb_typeof(f -> 'stats') <> 'array' or jsonb_array_length(f -> 'stats') > 30) then
        raise exception 'A chart has 30 stats at most.';
      end if;
      if f ? 'options' and (jsonb_typeof(f -> 'options') <> 'array' or jsonb_array_length(f -> 'options') <> 2
                            or char_length(f -> 'options' ->> 0) > 40 or char_length(f -> 'options' ->> 1) > 40) then
        raise exception 'A yes-or-no field has two choices of 40 characters or fewer.';
      end if;
    end loop;
    st := case when jsonb_typeof(s -> 'stats') = 'array' then s -> 'stats' else null end;
    if st is not null and jsonb_array_length(st) > 30 then raise exception 'A chart has 30 stats at most.'; end if;
    -- Every stat, on the Block or a chart: a key and a name, and which way is better.
    for ch in select x from jsonb_array_elements(coalesce(st, '[]'::jsonb)) x
              union all select x from jsonb_array_elements(s -> 'fields') f2, jsonb_array_elements(case when jsonb_typeof(f2 -> 'stats') = 'array' then f2 -> 'stats' else '[]'::jsonb end) x loop
      if jsonb_typeof(ch -> 'key') <> 'string' or jsonb_typeof(ch -> 'label') <> 'string'
         or char_length(ch ->> 'key') not between 1 and 120 or char_length(ch ->> 'label') not between 1 and 40
         or coalesce(ch ->> 'better', '') not in ('high', 'low') then
        raise exception 'Every stat needs a name of 40 characters or fewer.';
      end if;
    end loop;
    update public.game_blocks
    set fields = s -> 'fields', stats = case when st is null or jsonb_array_length(st) = 0 then null else st end
    where game_id = d.game_id and block_key = d.block_key;
  end if;

  -- A Planner's setup: rebuilt from what's checked, never copied.
  if s ? 'plan' then
    if gb.type <> 'planner' then raise exception 'That Block isn''t a Planner.'; end if;
    if coalesce(bef -> 'plan', 'null'::jsonb) is distinct from coalesce(gb.plan_setup, 'null'::jsonb) then
      raise exception 'The setup of % changed since this was sent. Open Set up and send it again.', gb.title;
    end if;
    p := s -> 'plan';
    if jsonb_typeof(p) <> 'object' or not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = p ->> 'roster' and type = 'characters') then
      raise exception 'A Planner picks its party from a Characters Block in this game.';
    end if;
    plan := jsonb_build_object('roster', p ->> 'roster');
    if jsonb_typeof(p -> 'size') = 'number' then
      -- Clamped before it becomes a whole number, so a huge one can't overflow.
      size := least(100, greatest(1, round((p ->> 'size')::numeric)))::int;
      plan := plan || jsonb_build_object('size', size);
    end if;
    if jsonb_typeof(p -> 'unlock') = 'array' then
      -- In the order given, without repeats.
      select coalesce(jsonb_agg(x order by i), '[]'::jsonb) into unlock
      from (select x, min(i) as i from jsonb_array_elements_text(p -> 'unlock') with ordinality t(x, i)
            where i <= 12 and char_length(x) between 1 and 120 group by x) v;
      if jsonb_array_length(unlock) > 0 then plan := plan || jsonb_build_object('unlock', unlock); end if;
    end if;
    if nullif(p ->> 'classes', '') is not null then
      if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = p ->> 'classes' and type = 'classes') then
        raise exception 'The class steps come from a Classes Block in this game.';
      end if;
      plan := plan || jsonb_build_object('classes', p ->> 'classes');
    end if;
    if jsonb_typeof(p -> 'slots') = 'array' then
      if jsonb_array_length(p -> 'slots') > 12 then raise exception 'A Planner has 12 gear slots at most.'; end if;
      for slot in select * from jsonb_array_elements(p -> 'slots') loop
        if coalesce(slot ->> 'key', '') !~ '^[a-z0-9-]{1,30}$' or char_length(btrim(coalesce(slot ->> 'label', ''))) not between 1 and 40 then
          raise exception 'Every gear slot needs a name of 40 characters or fewer.';
        end if;
        if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = slot ->> 'from' and type = 'items') then
          raise exception 'The gear slot % picks from an Items Block in this game.', btrim(slot ->> 'label');
        end if;
        cnt := case when jsonb_typeof(slot -> 'count') = 'number' then least(10, greatest(1, round((slot ->> 'count')::numeric)))::int else 1 end;
        vals := null;
        if jsonb_typeof(slot -> 'tag') = 'object' and jsonb_typeof(slot -> 'tag' -> 'values') = 'array'
           and char_length(coalesce(slot -> 'tag' ->> 'key', '')) between 1 and 120 then
          select coalesce(jsonb_agg(x order by i), '[]'::jsonb) into vals
          from (select x, min(i) as i from jsonb_array_elements_text(slot -> 'tag' -> 'values') with ordinality t(x, i)
                where i <= 40 and char_length(x) between 1 and 60 group by x) v;
        end if;
        slots := slots || jsonb_build_array(jsonb_build_object('key', slot ->> 'key', 'label', btrim(slot ->> 'label'), 'from', slot ->> 'from', 'count', cnt)
          || case when vals is not null and jsonb_array_length(vals) > 0 then jsonb_build_object('tag', jsonb_build_object('key', slot -> 'tag' ->> 'key', 'values', vals)) else '{}'::jsonb end);
      end loop;
      if jsonb_array_length(slots) > 0 then plan := plan || jsonb_build_object('slots', slots); end if;
    end if;
    update public.game_blocks set plan_setup = plan where game_id = d.game_id and block_key = d.block_key;
  end if;

  -- A map picture: one of our uploads for this game, by the author or a moderator.
  if s ? 'map' then
    if gb.type <> 'collection' or coalesce(gb.look, '') <> 'map' then raise exception 'That Block has no map.'; end if;
    if coalesce(bef -> 'map', 'null'::jsonb) is distinct from coalesce(gb.map, 'null'::jsonb) then
      raise exception 'The map of % changed since this was sent. Open Map and send it again.', gb.title;
    end if;
    m := s -> 'map';
    pic := m ->> 'picture';
    if jsonb_typeof(m) <> 'object' or pic is null
       or pic !~ ('^' || regexp_replace(d.game_id, '([^a-z0-9-])', '', 'g') || '/' || uuid_re || '/' || uuid_re || '\.(webp|jpg|gif|png)$')
       or split_part(pic, '/', 1) <> d.game_id then
      raise exception 'That map picture isn''t one of ours.';
    end if;
    if split_part(pic, '/', 2) <> d.author_id::text and not exists (select 1 from public.moderators where game_id = d.game_id and profile_id::text = split_part(pic, '/', 2)) then
      raise exception 'That map picture was uploaded by someone else.';
    end if;
    if jsonb_typeof(m -> 'w') <> 'number' or jsonb_typeof(m -> 'h') <> 'number' then raise exception 'The map picture needs its size.'; end if;
    w := least(20000, greatest(1, round((m ->> 'w')::numeric)))::int;
    h := least(20000, greatest(1, round((m ->> 'h')::numeric)))::int;
    credit := left(btrim(regexp_replace(coalesce(m ->> 'credit', ''), '\s+', ' ', 'g')), 80);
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
         or spic !~ ('^' || regexp_replace(d.game_id, '([^a-z0-9-])', '', 'g') || '/' || uuid_re || '/' || uuid_re || '\.(webp|jpg|gif|png)$')
         or split_part(spic, '/', 1) <> d.game_id then
        raise exception 'That straightened map isn''t one of ours.';
      end if;
      if split_part(spic, '/', 2) <> d.author_id::text and not exists (select 1 from public.moderators where game_id = d.game_id and profile_id::text = split_part(spic, '/', 2)) then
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

    -- Zones (cleanZones): an id, a name, 3 to 80 points inside the picture, a color, and an entry it's about.
    zn := m -> 'zones';
    if jsonb_typeof(zn) = 'array' then
      if jsonb_array_length(zn) > 60 then raise exception 'A map has 60 zones at most.'; end if;
      with z as (
        select i, x,
          (select jsonb_agg(jsonb_build_object('x', round(least(100, greatest(0, (q ->> 'x')::numeric)), 1), 'y', round(least(100, greatest(0, (q ->> 'y')::numeric)), 1)) order by j)
           from jsonb_array_elements(x -> 'points') with ordinality as u(q, j)
           where j <= 80 and jsonb_typeof(q) = 'object' and jsonb_typeof(q -> 'x') = 'number' and jsonb_typeof(q -> 'y') = 'number') as pts,
          (select b.page_key from public.game_blocks b join public.cards c on c.game_id = b.game_id and c.block_key = b.block_key
           where b.game_id = d.game_id and b.page_key is not null and b.block_key = x -> 'link' ->> 'block' and c.slug = x -> 'link' ->> 'entry') as page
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

    update public.game_blocks
    set map = jsonb_build_object('picture', pic, 'w', w, 'h', h) || case when credit <> '' then jsonb_build_object('credit', credit) else '{}'::jsonb end
      || case when sg is not null then jsonb_build_object('straight', sg) else '{}'::jsonb end
      || case when cr is not null then jsonb_build_object('crop', cr) else '{}'::jsonb end
      || case when lb is not null then jsonb_build_object('labels', lb) else '{}'::jsonb end
      || case when zn is not null then jsonb_build_object('zones', zn) else '{}'::jsonb end
      || case when ps is not null then jsonb_build_object('pinStyle', ps) else '{}'::jsonb end
    where game_id = d.game_id and block_key = d.block_key;
  end if;

  update public.drafts
  set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;
end $$;

revoke all on function public.ship_setup(public.drafts) from public, anon, authenticated;

-- What to read: publishing a map Draft keeps its straightening, framing, labels, zones and pin look, and setups still publish.
select
  (select pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) like '%jsonb_build_object(''straight'', sg)%') as map_straightening_kept,
  (select pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) like '%jsonb_build_object(''zones'', zn)%') as map_labels_and_zones_kept,
  (select pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) like '%jsonb_build_object(''pinStyle'', ps)%') as map_pin_look_kept,
  (select pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) like '%jsonb_build_object(''crop'', cr)%') as map_framing_kept,
  (select pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure) like '%Change the type on its own%') as types_can_still_change,
  (select pg_get_functiondef('public.ship_draft(uuid)'::regprocedure) like '%ship_setup%') as publishing_writes_setups;
