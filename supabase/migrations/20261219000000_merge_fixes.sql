-- Village: a second fix can't undo the first. Publishing a fix merges it, part by part.
--
-- Before this, ship_draft copied a fix's whole content into the entry's new version, so a fix
-- written before another one was published put the other one's parts back as they were.
-- Now a fix to an entry that changed since it was written (its base revision is no longer the
-- Stable one) only sends the parts it changed, on top of what's in the app now:
--
--   parts      name, picture, every other top-level key, each stat on its own, and each section
--              matched by its label. A list or map (categories, routes, perRoute) is one part:
--              nothing is merged inside it.
--   a clash    a part this fix changed that also changed in the app since, to something else.
--              Publishing then stops with the parts named ("Stats changed since this fix was
--              written."), unless a moderator publishes it anyway (force): this fix's values win
--              for the clashing parts only, and everything else still merges.
--
-- Unchanged: a fix whose base is the Stable version publishes exactly as before (its content as
-- written), and removals, setups, new entries, new Pages and Blocks and game settings are untouched.
--
-- ship_batch no longer sets a row aside just because its entry changed since it was sent: the row
-- merges like any fix, and only a real clash (ship_draft refusing) sets it aside.
--
-- The workshop's draft card says the same thing before publishing (src/lib/merge.ts mirrors
-- entry_parts and merge_entry below: change both together). Safe to run twice.

-- An entry's parts, as one flat map: top-level keys, 'stats:<key>' and 'sections:<label>'.
-- Blank sections are left out, so adding an empty one isn't a change.
create or replace function public.entry_parts(c jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select key as k, value as v from jsonb_each(case when jsonb_typeof(c) = 'object' then c else '{}'::jsonb end)
    where key not in ('stats', 'sections')
    union all
    select 'stats:' || key, value from jsonb_each(case when jsonb_typeof(c -> 'stats') = 'object' then c -> 'stats' else '{}'::jsonb end)
    union all
    select 'sections:' || (s ->> 'label'), s
    from jsonb_array_elements(case when jsonb_typeof(c -> 'sections') = 'array' then c -> 'sections' else '[]'::jsonb end) s
    where jsonb_typeof(s) = 'object' and s ->> 'label' is not null
      and (regexp_replace(coalesce(s ->> 'text', ''), '^\s+|\s+$', '', 'g') <> '' or (s - 'label' - 'text') <> '{}'::jsonb)
  ) x
$$;

-- One part's value for comparing: missing, null, blank, false, [] and {} all mean "empty", and
-- words are compared without spaces at either end (as "What changes" does).
create or replace function public.part_value(v jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when v is null or v in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'false'::jsonb) then null
    when jsonb_typeof(v) = 'string' then to_jsonb(nullif(regexp_replace(v #>> '{}', '^\s+|\s+$', '', 'g'), ''))
    when jsonb_typeof(v) = 'object' and v ? 'label' and v ? 'text' then
      v || jsonb_build_object('text', regexp_replace(coalesce(v ->> 'text', ''), '^\s+|\s+$', '', 'g'))
    else v end
$$;

-- A part's name in words, for the clash message.
create or replace function public.part_words(p text) returns text
language sql immutable set search_path = public as $$
  select case
    when p like 'stats:%' then 'Stats'
    when p like 'sections:%' then substr(p, 10)
    else coalesce(jsonb_build_object(
      'name', 'Name', 'icon', 'Picture', 'iconFrame', 'Picture framing', 'description', 'Description',
      'categories', 'Filters', 'routes', 'Appears on', 'perRoute', 'Route notes', 'stat', 'Key fact',
      'order', 'Order', 'spot', 'Pin', 'wiki', 'Wiki page', 'spoiler', 'Spoiler', 'flag', 'Confirmed',
      'source', 'Source', 'header', 'Tier card') ->> p, p) end
$$;

-- Merges a fix: `mine` was written from `base`, and `cur` is what's in the app now. Every part
-- mine changed goes on top of cur; `clashes` names the parts cur also changed, to something else.
create or replace function public.merge_entry(base jsonb, mine jsonb, cur jsonb, out merged jsonb, out clashes text[])
language plpgsql immutable set search_path = public as $$
declare
  bp jsonb := public.entry_parts(base);
  mp jsonb := public.entry_parts(mine);
  cp jsonb := public.entry_parts(cur);
  out_parts jsonb := public.entry_parts(cur);
  p text;
  secs jsonb := '[]'::jsonb;
  s jsonb;
  placed text[] := '{}';
begin
  clashes := '{}';
  for p in select k from (select jsonb_object_keys(bp) as k union select jsonb_object_keys(mp)) x order by k loop
    continue when public.part_value(bp -> p) is not distinct from public.part_value(mp -> p);
    if public.part_value(bp -> p) is distinct from public.part_value(cp -> p)
       and public.part_value(cp -> p) is distinct from public.part_value(mp -> p) then
      clashes := clashes || p;
    end if;
    if mp ? p then out_parts := out_parts || jsonb_build_object(p, mp -> p);
    else out_parts := out_parts - p;
    end if;
  end loop;

  -- Back into an entry: top-level keys, the stats map, then sections in the app's order, with
  -- ones this fix added after them, in its order.
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into merged
  from jsonb_each(out_parts) where key not like 'stats:%' and key not like 'sections:%';
  if cur ? 'stats' or mine ? 'stats' or exists (select 1 from jsonb_object_keys(out_parts) k where k like 'stats:%') then
    merged := merged || jsonb_build_object('stats', (select coalesce(jsonb_object_agg(substr(key, 7), value), '{}'::jsonb)
                                                     from jsonb_each(out_parts) where key like 'stats:%'));
  end if;
  for s in
    select e from jsonb_array_elements(case when jsonb_typeof(cur -> 'sections') = 'array' then cur -> 'sections' else '[]'::jsonb end) e
    union all
    select e from jsonb_array_elements(case when jsonb_typeof(mine -> 'sections') = 'array' then mine -> 'sections' else '[]'::jsonb end) e
  loop
    p := 'sections:' || (s ->> 'label');
    continue when s ->> 'label' is null or p = any(placed) or not out_parts ? p;
    secs := secs || jsonb_build_array(out_parts -> p);
    placed := placed || p;
  end loop;
  merged := merged || jsonb_build_object('sections', secs);
  if not merged ? 'categories' then merged := merged || jsonb_build_object('categories', '{}'::jsonb); end if;
end $$;

revoke all on function public.entry_parts(jsonb) from public, anon, authenticated;
revoke all on function public.part_value(jsonb) from public, anon, authenticated;
revoke all on function public.part_words(text) from public, anon, authenticated;
revoke all on function public.merge_entry(jsonb, jsonb, jsonb) from public, anon, authenticated;

-- Publishing a Draft, with `force` for a moderator publishing a clashing fix anyway. A copy of
-- ship_draft from 20261204000000_game_settings.sql plus the merge (marked below).
create or replace function public.ship_draft(draft uuid, force boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  d   public.drafts;
  cid uuid;
  rid bigint;
  base text;
  new_slug text;
  n   int := 1;
  -- The merge
  body    jsonb;
  cur_rid bigint;
  base_c  jsonb;
  cur_c   jsonb;
  m       record;
  words   text[];
begin
  select * into d from public.drafts where id = draft for update;
  if d.id is null then raise exception 'That Draft no longer exists.'; end if;
  if not public.is_moderator(d.game_id) then raise exception 'Only moderators can publish Drafts.'; end if;
  if d.status not in ('checking', 'open', 'approved') then raise exception 'This Draft has already been decided.'; end if;

  -- A new Page or Block: it creates them, and has no entry.
  if d.action in ('add_page', 'add_block') then
    perform public.ship_structure(d);
    update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
    where draft_id = d.id and status = 'open';
    return null;
  end if;

  -- A game's settings: they change the game, and have no entry.
  if d.action = 'game' then
    perform public.ship_game(d);
    update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
    where draft_id = d.id and status = 'open';
    return null;
  end if;

  -- A Block's setup: it changes the Block, and has no entry.
  if d.action = 'setup' then
    perform public.ship_setup(d);
    update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
    where draft_id = d.id and status = 'open';
    return null;
  end if;

  cid := d.card_id;
  if cid is not null then
    if not exists (select 1 from public.cards c where c.id = cid and c.game_id = d.game_id) then
      raise exception 'That entry isn''t in this game.';
    end if;
    -- Every entry in the app has a Stable version; one without has been removed.
    if not exists (select 1 from public.card_pointers p where p.card_id = cid and p.channel = 'stable') then
      raise exception 'That entry was removed from the app.';
    end if;
  end if;

  -- A removal: the entry leaves the app. Its versions stay, for bringing it back.
  if d.action = 'remove' then
    delete from public.card_pointers where card_id = cid;

    update public.drafts
    set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
    where id = d.id;

    -- Fixes still waiting on it have nothing left to change. Batch rows are set aside by
    -- ship_batch itself when their batch is published.
    update public.drafts
    set status = 'declined', decided_by = auth.uid(), decided_at = now(),
        decline_reason = 'The entry was removed from the app.'
    where card_id = cid and id <> d.id and batch_id is null
      and status in ('checking', 'open', 'approved', 'preview');

    update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
    where draft_id = d.id and status = 'open';

    return null;
  end if;

  body := d.content;

  -- The merge: a fix to an entry that changed since it was written sends only its own changes.
  if cid is not null and d.base_revision_id is not null then
    select p.revision_id, r.content into cur_rid, cur_c
    from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
    where p.card_id = cid and p.channel = 'stable';
    if cur_rid is distinct from d.base_revision_id then
      select r.content into base_c from public.card_revisions r where r.id = d.base_revision_id and r.card_id = cid;
      if base_c is not null then
        select * into m from public.merge_entry(base_c, d.content, cur_c);
        if coalesce(array_length(m.clashes, 1), 0) > 0 and not coalesce(force, false) then
          select array_agg(w order by first) into words from (
            select public.part_words(c) as w, min(i) as first from unnest(m.clashes) with ordinality as t(c, i) group by 1) x;
          raise exception '% changed since this fix was written.',
            case when array_length(words, 1) = 1 then words[1]
                 else array_to_string(words[1:array_length(words, 1) - 1], ', ') || ' and ' || words[array_length(words, 1)] end;
        end if;
        body := m.merged;
      end if;
    end if;
  end if;

  if cid is null then
    base := trim(both '-' from regexp_replace(lower(coalesce(d.content->>'name', d.title)), '[^a-z0-9]+', '-', 'g'));
    if base = '' then base := 'entry'; end if;
    new_slug := base;
    while exists (select 1 from public.cards c where c.game_id = d.game_id and c.block_key = d.block_key and c.slug = new_slug) loop
      n := n + 1;
      new_slug := base || '-' || n;
    end loop;
    insert into public.cards (game_id, block_key, slug, position)
    values (d.game_id, d.block_key, new_slug,
            coalesce((select max(position) + 1 from public.cards c where c.game_id = d.game_id and c.block_key = d.block_key), 0))
    returning id into cid;
  end if;

  insert into public.card_revisions (card_id, content, summary, draft_id, created_by)
  values (cid, body, d.title, d.id, auth.uid())
  returning id into rid;

  insert into public.card_pointers (card_id, channel, revision_id, updated_by)
  values (cid, 'stable', rid, auth.uid())
  on conflict (card_id, channel) do update
    set revision_id = excluded.revision_id, updated_by = excluded.updated_by, updated_at = now();

  update public.drafts
  set status = 'stable', card_id = cid, decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;

  update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where draft_id = d.id and status = 'open';

  return rid;
end $$;

-- The one everything already calls: publishing without force.
create or replace function public.ship_draft(draft uuid) returns bigint
language sql security definer set search_path = public as $$
  select public.ship_draft(draft, false)
$$;

-- Publishing a batch: a copy of 20261112000000_draft_batches.sql without the "entry changed since"
-- check. A row now merges like any fix; ship_draft refusing it (a clash) sets it aside.
create or replace function public.ship_batch(batch uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b       public.draft_batches;
  d       public.drafts;
  shipped int := 0;
  aside   int := 0;
begin
  select * into b from public.draft_batches where id = batch for update;
  if b.id is null then raise exception 'That batch no longer exists.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(b.game_id) then
    raise exception 'Only this game''s moderators can publish a batch.' using errcode = 'P0001';
  end if;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;

  for d in select * from public.drafts where batch_id = batch and status in ('checking', 'open', 'approved') order by created_at, id loop
    if d.card_id is null and exists (
      select 1 from public.cards c
      join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
      join public.card_revisions r on r.id = p.revision_id
      where c.game_id = d.game_id and c.block_key = d.block_key
        and lower(trim(r.content ->> 'name')) = lower(trim(d.content ->> 'name'))) then
      update public.drafts set batch_id = null where id = d.id;
      aside := aside + 1;
      continue;
    end if;
    -- One row that can't be published (a clash, an odd value) is set aside as its own Draft,
    -- and the rest still publish.
    begin
      perform public.ship_draft(d.id, false);
      shipped := shipped + 1;
    exception when others then
      update public.drafts set batch_id = null where id = d.id;
      aside := aside + 1;
    end;
  end loop;

  update public.draft_batches set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = batch returning * into b;
  perform public.batch_notes(b, shipped, aside);
  return jsonb_build_object('shipped', shipped, 'aside', aside);
end $$;
revoke execute on function public.ship_batch(uuid) from public, anon;
grant execute on function public.ship_batch(uuid) to authenticated;

-- What to read: fixes merge, both ways of publishing exist, and the earlier kinds still publish.
select
  (select pg_get_functiondef('public.ship_draft(uuid, boolean)'::regprocedure) like '%merge_entry%') as fixes_merge,
  (select pg_get_functiondef('public.ship_draft(uuid)'::regprocedure) like '%ship_draft(draft, false)%') as plain_publish_still_works,
  (select pg_get_functiondef('public.ship_draft(uuid, boolean)'::regprocedure) like '%ship_setup%') as setups_still_work,
  (select pg_get_functiondef('public.ship_draft(uuid, boolean)'::regprocedure) like '%ship_game%') as game_settings_still_work,
  (select pg_get_functiondef('public.ship_batch(uuid)'::regprocedure) not like '%is distinct from d.base_revision_id%') as batches_merge_too,
  (select (public.merge_entry('{"name":"A","stats":{"hp":1},"description":"x","sections":[],"categories":{}}',
                              '{"name":"A","stats":{"hp":1},"description":"y","sections":[],"categories":{}}',
                              '{"name":"A","stats":{"hp":2},"description":"x","sections":[],"categories":{}}')).merged
          = '{"name":"A","stats":{"hp":2},"description":"y","sections":[],"categories":{}}'::jsonb) as two_fixes_both_land;
