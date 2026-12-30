-- Sheets as a Block any builder can suggest (docs/blocks/planner.md, "Sheets").
--
-- Moderators can already add one. Anyone else's new Block goes in as a Draft, and publishing it refused a Planner with
-- no Characters Block. This replaces that one function, ship_structure, with a copy of today's plus two changes:
-- 1. A Planner sent as Sheets ("sheets": true, no roster) is made with just that. Refused when the game has a Planner
--    already: every Planner has sheets.
-- 2. A new Page called "Sheets", "My map" or "Credits" gets "-page" in its address, so it can't clash with the app's own.
-- No table, policy or saved row changes. Safe to run twice. Run order: after 20270112000000_sheets.sql. If
-- 20261122000000_page_block_drafts.sql is ever run again, run this one again after it.

create or replace function public.ship_structure(d public.drafts) returns void
language plpgsql security definer set search_path = public as $$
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
  if btype is null or btype not in ('characters', 'items', 'classes', 'guide', 'tierlist', 'planner', 'checklist', 'timeline') then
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
    -- Sheets: a Planner with no party. Every Planner has them, so a game needs only one.
    select g.title into btitle_there from public.game_blocks g where g.game_id = d.game_id and g.type = 'planner' order by g.position limit 1;
    if found then raise exception 'This game has sheets already, in %.', btitle_there; end if;
    plan := '{"sheets": true}'::jsonb;
  elsif btype = 'planner' then
    if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = b ->> 'roster' and type = 'characters') then
      raise exception 'A Planner picks its party from a Characters Block in this game.';
    end if;
    plan := jsonb_build_object('roster', b ->> 'roster');
    if nullif(b ->> 'classes', '') is not null then
      if not exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = b ->> 'classes' and type = 'classes') then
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

  insert into public.game_blocks (game_id, block_key, title, position, page_key, type, icon, intro, filters, by_route, tier_setup, plan_setup)
  values (d.game_id, bkey, btitle,
          coalesce((select max(position) + 1 from public.game_blocks where game_id = d.game_id), 0),
          pkey, btype, bicon, bintro, filt,
          coalesce(b ->> 'byRoute' = 'true', false) and btype not in ('guide', 'tierlist'),
          tiers, plan);

  update public.drafts
  set status = 'stable', block_key = bkey, decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;
end $$;

-- Called by ship_draft only, as before.
revoke all on function public.ship_structure(public.drafts) from public, anon, authenticated;

select
  pg_get_functiondef('public.ship_structure(public.drafts)'::regprocedure) like '%"sheets": true%'  as builders_can_suggest_sheets,
  not has_function_privilege('authenticated', 'public.ship_structure(public.drafts)', 'execute')    as only_publishing_calls_it;
