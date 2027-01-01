-- Last changed by 20270129000000_more_maps.sql
-- Before that: 20261122000000_page_block_drafts.sql, 20270113000000_sheets_block.sql, 20270114000000_delete_blocks.sql
CREATE OR REPLACE FUNCTION public.ship_structure(d drafts)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c        jsonb := d.content;
  b        jsonb := coalesce(d.content -> 'block', '{}'::jsonb);
  pg       jsonb := coalesce(d.content -> 'page', '{}'::jsonb);
  pkey     text;
  bkey     text;
  base     text;
  n        int;
  btitle   text := btrim(coalesce(b ->> 'title', ''));
  btype    text := b ->> 'type';
  bicon    text := coalesce(nullif(b ->> 'icon', ''), 'BookOpen');
  bintro   text := nullif(btrim(coalesce(b ->> 'intro', '')), '');
  ptitle   text := btrim(coalesce(pg ->> 'title', ''));
  pshort   text;
  picon    text := coalesce(nullif(pg ->> 'icon', ''), 'BookOpen');
  ptint    text := pg ->> 'tint';
  filt     text[];
  tiers    jsonb;
  plan     jsonb;
  size     int;
  btitle_there text;
begin
  -- The Block: its name, type, symbol and line.
  if char_length(btitle) not between 1 and 60 then raise exception 'The Block needs a name of 60 characters or fewer.'; end if;
  if btype is null or (btype not in ('characters', 'items', 'classes', 'guide', 'tierlist', 'planner', 'checklist', 'timeline')
     and not (btype = 'collection' and coalesce(b ->> 'look', '') = 'map')) then
    raise exception 'That Block type can''t be added here.';
  end if;
  if bicon !~ '^[A-Za-z0-9]{1,40}$' then raise exception 'That symbol isn''t one of ours.'; end if;
  if char_length(coalesce(bintro, '')) > 200 then raise exception 'The Block''s line is longer than 200 characters.'; end if;
  select coalesce(array_agg(left(x, 40)), '{}') into filt
  from (select jsonb_array_elements_text(case when jsonb_typeof(b -> 'filters') = 'array' then b -> 'filters' else '[]'::jsonb end) as x limit 5) f;

  -- The Page: a new one, or one that's there.
  if d.action = 'add_page' then
    if char_length(ptitle) not between 1 and 40 then raise exception 'The Page needs a name of 40 characters or fewer.'; end if;
    if picon !~ '^[A-Za-z0-9]{1,40}$' then raise exception 'That symbol isn''t one of ours.'; end if;
    if ptint is null or ptint not in ('leaf', 'sky', 'berry', 'sun', 'plum', 'teal', 'indigo', 'slate') then raise exception 'That isn''t one of the Page colors.'; end if;
    pshort := left(coalesce(nullif(btrim(coalesce(pg ->> 'short', '')), ''), split_part(ptitle, ' ', 1)), 24);
    base := public.key_from(ptitle, 'new-page');
    -- The app's own routes beside Pages (src/app/g/[game]/, and RESERVED_PAGE_KEYS in src/lib/block-types.ts):
    -- a Page called "Tiers" at /g/<game>/tiers would open the tier list route instead.
    if base in ('workshop', 'plans', 'tiers', 'credits', 'my-map', 'sheets', 'opengraph-image') then base := base || '-page'; end if;
    pkey := base; n := 1;
    while exists (select 1 from public.app_pages where game_id = d.game_id and page_key = pkey) loop
      n := n + 1; pkey := base || '-' || n;
    end loop;
    insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position)
    values (d.game_id, pkey, ptitle, pshort, picon, ptint, '',
            coalesce((select max(position) + 1 from public.app_pages where game_id = d.game_id), 0));
  else
    pkey := c ->> 'pageKey';
    if pkey is null or not exists (select 1 from public.app_pages where game_id = d.game_id and page_key = pkey) then
      raise exception 'The Page this Block was for isn''t in the app any more.';
    end if;
  end if;

  -- What a Tier list ranks: a Block with pieces, on the same Page. What a Planner picks from: a
  -- Characters Block in this game, and optionally a Classes Block. Built here, never copied.
  if btype = 'tierlist' then
    if not exists (select 1 from public.game_blocks where game_id = d.game_id and page_key = pkey
                   and block_key = b ->> 'ranks' and type in ('characters', 'items', 'classes')) then
      raise exception 'A Tier list ranks a Characters, Items or Classes Block on its own Page.';
    end if;
    tiers := jsonb_build_object('ranks', b ->> 'ranks', 'tiers',
      '[{"key":"s","label":"S"},{"key":"a","label":"A"},{"key":"b","label":"B"},{"key":"c","label":"C"},{"key":"d","label":"D"}]'::jsonb);
  elsif btype = 'planner' and b -> 'sheets' = 'true'::jsonb and nullif(b ->> 'roster', '') is null then
    -- Sheets: a Planner with no party. A player's sheets are the same wherever they open, so a game needs only one.
    btitle_there := public.sheets_block(d.game_id);
    if btitle_there is not null then raise exception 'This game has sheets already, in %.', btitle_there; end if;
    plan := '{"sheets": true}'::jsonb;
  elsif btype = 'planner' then
    if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = b ->> 'roster' and type = 'characters' and page_key is not null) then
      raise exception 'A Planner picks its party from a Characters Block in this game.';
    end if;
    plan := jsonb_build_object('roster', b ->> 'roster');
    if nullif(b ->> 'classes', '') is not null then
      if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = b ->> 'classes' and type = 'classes' and page_key is not null) then
        raise exception 'The class steps come from a Classes Block in this game.';
      end if;
      plan := plan || jsonb_build_object('classes', b ->> 'classes');
    end if;
    if jsonb_typeof(b -> 'size') = 'number' then
      -- Clamped before it becomes a whole number, so a huge one can't overflow.
      size := least(100, greatest(1, round((b ->> 'size')::numeric)))::int;
      plan := plan || jsonb_build_object('size', size);
    end if;
  end if;

  -- The Block's key: the one the Draft suggested if it fits and is free, else made from its name.
  base := case when d.block_key ~ '^[a-z0-9-]{2,48}$' then left(d.block_key, 40) else public.key_from(btitle, 'new-block') end;
  bkey := base; n := 1;
  while exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = bkey) loop
    n := n + 1; bkey := base || '-' || n;
  end loop;

  insert into public.game_blocks (game_id, block_key, title, position, page_key, type, icon, intro, filters, by_route, tier_setup, plan_setup, look)
  values (d.game_id, bkey, btitle,
          coalesce((select max(position) + 1 from public.game_blocks where game_id = d.game_id), 0),
          pkey, btype, bicon, bintro, filt,
          coalesce(b ->> 'byRoute' = 'true', false) and btype not in ('guide', 'tierlist'),
          tiers, plan, case when btype = 'collection' then 'map' end);

  update public.drafts
  set status = 'stable', block_key = bkey, decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;
end $function$;
