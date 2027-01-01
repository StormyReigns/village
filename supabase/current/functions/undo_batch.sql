-- Last changed by 20270123000000_put_back.sql
CREATE OR REPLACE FUNCTION public.undo_batch(batch uuid, why text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me     uuid := auth.uid();
  v_why  text := nullif(btrim(why), '');
  b      public.draft_batches;
  page   text;
  x      record;
  live   public.card_revisions;
  was    public.card_revisions;
  m      record;
  body   jsonb;
  rid    bigint;
  back   int := 0;
  gone   int := 0;
  absent int := 0;
  kept   text[] := '{}';
begin
  select * into b from public.draft_batches y where y.id = batch;
  if me is null or b.id is null or not public.is_moderator(b.game_id) then
    raise exception 'Only this game''s moderators can undo a sheet.' using errcode = 'P0001';
  end if;
  select * into b from public.draft_batches y where y.id = batch for update;
  if b.status <> 'stable' then raise exception 'This sheet isn''t in the app.' using errcode = 'P0001'; end if;
  if b.undone_at is not null then raise exception 'This sheet was already undone.' using errcode = 'P0001'; end if;
  if v_why is null or char_length(v_why) not between 3 and 300 then
    raise exception 'Say why, in 3 to 300 characters.' using errcode = 'P0001';
  end if;
  select page_key into page from public.game_blocks y where y.game_id = b.game_id and y.block_key = b.block_key;
  if page is null and exists (select 1 from public.drafts r where r.game_id = b.game_id and r.block_key = b.block_key
                              and r.action = 'remove_block' and r.status = 'stable') then
    raise exception 'The Block this belongs to was deleted from the app.' using errcode = 'P0001';
  end if;
  if not public.count_write('undo_batch', me, 10, interval '1 hour') then
    raise exception 'Slow down a little: 10 sheets undone an hour at most.' using errcode = 'P0001';
  end if;

  -- Every entry it touched, locked in one order, so two of these can't wait on each other.
  perform 1 from public.cards c
  where c.id in (select r.card_id from public.drafts d join public.card_revisions r on r.draft_id = d.id where d.batch_id = b.id and d.status = 'stable')
  order by c.id for update;
  perform 1 from public.card_pointers p
  where p.card_id in (select r.card_id from public.drafts d join public.card_revisions r on r.draft_id = d.id where d.batch_id = b.id and d.status = 'stable')
  order by p.card_id, p.channel for update;

  -- Rows set aside when it was published aren't in it any more. what: the version a row made.
  for x in
    select r.id as rev, r.card_id, r.content, d.title
    from public.drafts d join public.card_revisions r on r.draft_id = d.id
    where d.batch_id = b.id and d.status = 'stable' order by r.id
  loop
    select r.* into live from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
    where p.card_id = x.card_id and p.channel = 'stable';
    if live.id is null then absent := absent + 1; continue; end if;

    -- What was in the app just before this row, as every move of a pointer is written down. None: the row added the entry.
    select r.* into was from public.card_revisions r
    where r.id = (select e.from_revision from public.pointer_events e
                  where e.card_id = x.card_id and e.channel = 'stable' and e.to_revision = x.rev order by e.id limit 1);
    -- An entry with an older version was never the sheet's to take away, whatever isn't written down.
    if was.id is null then
      select r.* into was from public.card_revisions r where r.card_id = x.card_id and r.id < x.rev order by r.id desc limit 1;
    end if;

    if was.id is null then
      if live.content <> x.content then kept := kept || coalesce(nullif(live.content ->> 'name', ''), x.title); continue; end if;
      -- As when a removal is approved (ship_draft): it leaves the app, and fixes waiting on it have nothing left to change.
      delete from public.card_pointers p where p.card_id = x.card_id;
      update public.drafts d set status = 'declined', decided_by = me, decided_at = now(), decline_reason = 'The entry was removed from the app.'
      where d.card_id = x.card_id and d.batch_id is null and d.status in ('checking', 'open', 'approved', 'preview');
      gone := gone + 1;
      continue;
    end if;

    if live.content = x.content then
      body := was.content;
    else
      -- Changed since: the sheet's own changes, turned round, on top of what's there now.
      select * into m from public.merge_entry(x.content, was.content, live.content);
      if cardinality(m.clashes) > 0 then kept := kept || coalesce(nullif(live.content ->> 'name', ''), x.title); continue; end if;
      body := m.merged;
    end if;
    -- Someone put it right already.
    if public.entry_parts(body) = public.entry_parts(live.content) then absent := absent + 1; continue; end if;

    insert into public.card_revisions (card_id, content, game_version, summary, created_by)
    values (x.card_id, body, was.game_version, left('Undone: ' || b.title, 200), me) returning id into rid;
    update public.card_pointers p set revision_id = rid, updated_by = me, updated_at = now()
    where p.card_id = x.card_id and p.channel = 'stable';
    back := back + 1;
  end loop;

  update public.draft_batches y set undone_at = now(), undone_by = me where y.id = b.id;
  perform public.mod_note('batch_undone', b.game_id, b.author_id, p_ref => b.id::text, p_subject => b.title, p_reason => v_why);

  -- One note for the sheet, not one per entry. As above, a note never undoes it.
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, thread_key, kind, event)
    values (b.game_id, me, left(b.title || ' was undone.', 4000), page, 'block:' || b.block_key, 'system',
      jsonb_build_object('type', 'batch_undone', 'batch', b.id, 'author', b.author_id, 'back', back, 'out', gone,
                         'left', cardinality(kept), 'names', to_jsonb(kept[1:20]), 'reason', v_why));
  exception when others then
    raise warning 'Chat note for undoing sheet % skipped: %', b.id, sqlerrm;
  end;
  if b.author_id <> me then
    begin
      insert into public.inbox (profile_id, game_id, type, payload)
      values (b.author_id, b.game_id, 'batch_undone', jsonb_build_object('batch', b.id, 'by', me, 'reason', v_why,
        'title', b.title || ' was taken back out of the app', 'body', '“' || v_why || '” Your rows are kept.',
        'href', '/g/' || b.game_id || '/workshop'));
    exception when others then
      raise warning 'Inbox note for undoing sheet % skipped: %', b.id, sqlerrm;
    end;
  end if;

  return jsonb_build_object('back', back, 'out', gone, 'left', cardinality(kept), 'already', absent, 'names', to_jsonb(kept));
end $function$;
