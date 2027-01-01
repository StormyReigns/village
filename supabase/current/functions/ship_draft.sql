-- Last changed by 20261219000000_merge_fixes.sql
-- Before that: 20261022000000_app_pages.sql, 20261120000000_remove_requests.sql, 20261122000000_page_block_drafts.sql, 20261127000000_setup_drafts.sql, 20261204000000_game_settings.sql
CREATE OR REPLACE FUNCTION public.ship_draft(draft uuid)
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.ship_draft(draft, false)
$function$;

-- Last changed by 20270114000000_delete_blocks.sql
-- Before that: 20261219000000_merge_fixes.sql
CREATE OR REPLACE FUNCTION public.ship_draft(draft uuid, force boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
