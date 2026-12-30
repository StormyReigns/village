-- Deleting a Block, as a suggestion a moderator approves; and Sheets as a Block of its own (docs/workshop.md, "Deleting a Block";
-- docs/blocks/planner.md, "Sheets").
--
-- 1. Drafts get one more action, 'remove_block'. Anyone signed in can send one, with a reason; it changes nothing until a moderator
--    publishes it.
-- 2. Publishing it takes the Block off its Page (page_key becomes empty). Nothing is deleted: its entries, their history and players' own
--    parties, lists and sheets all stay, so restore_block can put it back. It's refused while a Tier list or Planner uses the Block. Updates
--    still waiting on it are declined, saying why.
-- 3. restore_block: a moderator puts it back where it was.
-- 4. A game can have a party Planner and Sheets. Before, a Planner counted as having sheets already.
-- 5. Fortune's Weave gets a Sheets Block on the Page its Planner is on. Sheets players made there stay theirs.
--
-- Run order: after 20270113000000_sheets_block.sql. Safe to run twice. ship_draft, draft_chat_note, inbox_draft_decided and ship_structure are
-- copies of the ones in use, each with the few lines these need.

-- 1. The action ----------------------------------------------------------------------------------------------------------
alter table public.drafts drop constraint if exists drafts_action_check;
alter table public.drafts add constraint drafts_action_check
  check (action in ('edit', 'remove', 'add_page', 'add_block', 'setup', 'game', 'remove_block')
         and (action = 'edit' or batch_id is null)
         and (action <> 'remove' or card_id is not null)
         and (action not in ('add_page', 'add_block', 'setup', 'game', 'remove_block') or card_id is null)
         and (action <> 'game' or block_key = '@game'));

-- 2. Publishing -----------------------------------------------------------------------------------------------------------
-- The game's Sheets Block in the app, by name, if it has one.
create or replace function public.sheets_block(g text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(b.title, 'Sheets') from public.game_blocks b
  where b.game_id = g and b.type = 'planner' and b.page_key is not null
    and b.plan_setup -> 'sheets' = 'true'::jsonb and nullif(b.plan_setup ->> 'roster', '') is null
  order by b.position limit 1
$$;
revoke all on function public.sheets_block(text) from public, anon, authenticated;

-- Called by ship_draft only (it checks the moderator and the Draft's status first).
create or replace function public.ship_block_removal(d public.drafts) returns void
language plpgsql security definer set search_path = public as $$
declare
  b     public.game_blocks;
  used  text;
  batch uuid;
begin
  select * into b from public.game_blocks where game_id = d.game_id and block_key = d.block_key for update;
  if b.block_key is null or b.page_key is null then raise exception 'That Block isn''t in the app any more.'; end if;

  select coalesce(o.title, o.block_key) into used from public.game_blocks o
  where o.game_id = d.game_id and o.block_key <> d.block_key and o.page_key is not null
    and (o.tier_setup ->> 'ranks' = d.block_key or o.plan_setup ->> 'roster' = d.block_key or o.plan_setup ->> 'classes' = d.block_key
         or coalesce(o.plan_setup -> 'slots', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('from', d.block_key)))
  order by o.position limit 1;
  if used is not null then raise exception '% uses this Block, so it can''t be deleted. Delete % first.', used, used; end if;

  -- What still waits on it has nothing left to change. A suggested new Block's key is only a suggestion, so those stay.
  update public.drafts
  set status = 'declined', decided_by = auth.uid(), decided_at = now(), decline_reason = 'The Block was deleted from the app.'
  where game_id = d.game_id and block_key = d.block_key and id <> d.id and batch_id is null
    and action in ('edit', 'remove', 'setup', 'remove_block') and status in ('checking', 'open', 'approved', 'preview');
  for batch in select id from public.draft_batches where game_id = d.game_id and block_key = d.block_key and status = 'open' loop
    perform public.decline_batch(batch, 'The Block was deleted from the app.');
  end loop;

  update public.game_blocks set page_key = null where game_id = d.game_id and block_key = d.block_key;

  -- Where it was is written here, from the Block itself, never from what the player sent.
  update public.drafts
  set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null,
      content = content || jsonb_build_object('name', coalesce(b.title, b.block_key), 'was', jsonb_build_object('page', b.page_key))
  where id = d.id;

end $$;
revoke all on function public.ship_block_removal(public.drafts) from public, anon, authenticated;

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

  -- Deleting a Block: it leaves the app, with everything in it kept.
  if d.action = 'remove_block' then
    perform public.ship_block_removal(d);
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

  if exists (select 1 from public.game_blocks where game_id = d.game_id and block_key = d.block_key and page_key is null)
     and exists (select 1 from public.drafts r where r.game_id = d.game_id and r.block_key = d.block_key and r.action = 'remove_block' and r.status = 'stable') then
    raise exception 'The Block this belongs to was deleted from the app.';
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

create or replace function public.draft_chat_note() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  page text;
  thread text;
  gone boolean := new.action in ('remove', 'remove_block');
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- A note must never undo a publish: if writing it fails for any reason, it's skipped (and logged).
  begin
    select page_key into page from public.game_blocks where game_id = new.game_id and block_key = new.block_key;
    if new.action = 'remove_block' then page := coalesce(page, new.content #>> '{was,page}'); end if;
    thread := case when new.card_id is null then 'draft:' || new.id else 'card:' || new.card_id end;
    -- The note carries the moderator who decided (the Draft's author if unknown); the chat
    -- shows it as the Village's note, naming both the author and the moderator.
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (
      new.game_id,
      coalesce(new.decided_by, new.author_id),
      left(case
        when new.status = 'stable' and gone then coalesce(nullif(new.content ->> 'name', ''), new.title) || ' was removed from the app.'
        when new.status = 'stable' then new.title || ' is now in the app.'
        else new.title || ' was declined' || coalesce(': ' || new.decline_reason, '.') end, 4000),
      page, new.id, thread, 'system',
      jsonb_build_object(
        'type', case when new.status = 'stable' then 'published' else 'declined' end,
        'draft', new.id,
        'author', new.author_id,
        'before', new.base_revision_id,
        'isNew', old.card_id is null,
        'removed', gone,
        'reason', new.decline_reason));
  exception when others then
    raise warning 'Chat note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;

create or replace function public.inbox_draft_decided() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ename text; bkey text; btype text; slug text; pkey text;
  gone boolean := (to_jsonb(new) ->> 'action') in ('remove', 'remove_block');
begin
  if new.status is not distinct from old.status or new.status not in ('stable', 'declined') then return new; end if;
  -- Deciding your own Draft isn't news to you.
  if new.decided_by is not distinct from new.author_id then return new; end if;
  begin
    if new.status = 'stable' and new.card_id is not null and not gone then
      select cd.block_key, cd.slug, b.page_key, b.type, rev.content ->> 'name' into bkey, slug, pkey, btype, ename
      from public.cards cd
      left join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key
      left join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
      left join public.card_revisions rev on rev.id = p.revision_id
      where cd.id = new.card_id;
    end if;
    insert into public.inbox (profile_id, game_id, type, payload)
    values (new.author_id, new.game_id,
      case when new.status = 'stable' then 'draft_published' else 'draft_declined' end,
      jsonb_strip_nulls(jsonb_build_object(
        'draft', new.id, 'title', left(new.title, 120), 'by', new.decided_by,
        'removed', case when gone then true end,
        'fresh', case when new.status = 'stable' and not gone and old.card_id is null and new.card_id is not null then true end,
        'reason', case when new.status = 'declined' then left(trim(new.decline_reason), 300) end,
        'card', new.card_id, 'entry', left(ename, 80), 'block', bkey, 'blockType', btype, 'slug', slug, 'page', pkey)));
  exception when others then
    raise warning 'Inbox note for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;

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
revoke all on function public.ship_structure(public.drafts) from public, anon, authenticated;

-- 3. Putting it back ------------------------------------------------------------------------------------------------------
create or replace function public.restore_block(draft uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  d     public.drafts;
  b     public.game_blocks;
  pkey  text;
  other text;
begin
  select * into d from public.drafts where id = draft;
  if d.id is null or d.action <> 'remove_block' then raise exception 'That didn''t delete a Block.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(d.game_id) then
    raise exception 'Only this game''s moderators can bring a Block back.' using errcode = 'P0001';
  end if;
  if d.status <> 'stable' then raise exception 'That Block was never deleted.' using errcode = 'P0001'; end if;
  select * into b from public.game_blocks where game_id = d.game_id and block_key = d.block_key for update;
  if b.block_key is null then raise exception 'That Block is gone for good.' using errcode = 'P0001'; end if;
  if b.page_key is not null then raise exception 'That Block is already back in the app.' using errcode = 'P0001'; end if;
  pkey := d.content #>> '{was,page}';
  if pkey is null or not exists (select 1 from public.app_pages where game_id = d.game_id and page_key = pkey) then
    raise exception 'The Page it was on isn''t in the app any more.' using errcode = 'P0001';
  end if;
  if b.type = 'planner' and b.plan_setup -> 'sheets' = 'true'::jsonb and nullif(b.plan_setup ->> 'roster', '') is null then
    other := public.sheets_block(d.game_id);
    if other is not null then raise exception 'This game has sheets already, in %.', other using errcode = 'P0001'; end if;
  end if;

  update public.game_blocks set page_key = pkey where game_id = d.game_id and block_key = d.block_key;

  -- The chat note must never undo bringing it back.
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (d.game_id, auth.uid(), left(coalesce(b.title, b.block_key) || ' is back in the app.', 4000), pkey, d.id, 'draft:' || d.id, 'system',
      jsonb_build_object('type', 'published', 'draft', d.id, 'author', d.author_id, 'before', null, 'isNew', false, 'restored', true, 'reason', null));
  exception when others then
    raise warning 'Chat note for bringing back Block % skipped: %', d.block_key, sqlerrm;
  end;
end $$;
revoke all on function public.restore_block(uuid) from public, anon;
grant execute on function public.restore_block(uuid) to authenticated;

-- 5. Fortune's Weave's own Sheets ------------------------------------------------------------------------------------------
insert into public.game_blocks (game_id, block_key, page_key, type, title, icon, plan_setup, position)
select p.game_id, 'your-sheets', p.page_key, 'planner', 'Your sheets', 'Table2', '{"sheets": true}'::jsonb,
       (select max(position) + 1 from public.game_blocks where game_id = p.game_id)
from (select game_id, page_key from public.game_blocks
      where game_id = 'fortunes-weave' and type = 'planner' and page_key is not null and plan_setup ->> 'roster' is not null
      order by position limit 1) p
where public.sheets_block(p.game_id) is null
on conflict (game_id, block_key) do nothing;

select
  (select pg_get_constraintdef(oid) like '%remove_block%' from pg_constraint where conname = 'drafts_action_check')              as deleting_can_be_suggested,
  pg_get_functiondef('public.ship_draft(uuid, boolean)'::regprocedure) like '%ship_block_removal%'                                as moderators_can_approve_it,
  has_function_privilege('authenticated', 'public.restore_block(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.restore_block(uuid)', 'execute')                                                as and_bring_it_back,
  (select count(*) from public.game_blocks where game_id = 'fortunes-weave' and plan_setup -> 'sheets' = 'true'::jsonb and page_key is not null) as sheets_in_fortunes_weave;
