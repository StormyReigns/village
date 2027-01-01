-- Last changed by 20270129000000_more_maps.sql
CREATE OR REPLACE FUNCTION public.clean_map(g text, author uuid, m jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
