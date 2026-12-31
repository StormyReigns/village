-- Putting an entry back to an earlier version, and undoing a published sheet (docs/workshop.md, "Earlier versions"). Safe to run twice.
-- Run after 20270122000000, in the SQL Editor as usual, before the site that goes with it: today's site works before and after it.
-- Running it changes no entry, no sheet and no version.
--
-- The rule: a game's moderators can put an entry back to any of its earlier versions, and undo a whole published sheet. Nothing is
--   deleted: putting back adds a version with the old one's content, so every version stays and any of this can be put back again.
--
-- What it adds:
-- 1. draft_batches.undone_at and undone_by: when a sheet was undone, and who did it. Only undo_batch writes them.
-- 2. revert_entry(card, to_revision, seen, why): one entry. `seen` is the version the moderator was looking at (null for an entry that's
--    out of the app), so nobody undoes a change they never saw. Why can be left out. 60 an hour.
-- 3. undo_batch(batch, why): a published sheet, in one step. Why is 3 to 300 characters. 10 an hour. For each row it put in the app:
--      fixed an entry, unchanged since      back to the version before the sheet
--      fixed an entry, changed since        only what the sheet changed comes off; if a later fix changed the same part, it's left as it is
--      added an entry, unchanged since      out of the app, with its versions kept
--      added an entry, changed since        left as it is
--      out of the app already               left out
--    It answers with how many of each, and the names of those left as they are.
-- 4. Both leave a note in the chat (event types put_back and batch_undone), tell whoever's change was taken out, and write one line in
--    the mod log. No one else's functions change, and no table's rights do.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.restore_game(text, text)') is null or to_regprocedure('public.merge_entry(jsonb, jsonb, jsonb)') is null
     or to_regprocedure('public.count_write(text, uuid, int, interval)') is null
     or to_regprocedure('public.mod_note(text, text, uuid, bigint, uuid, bigint, text, text, text)') is null then
    raise exception 'Run the migrations before this one first (up to 20270122000000).';
  end if;
end $$;

-- 1. A sheet that was undone ---------------------------------------------------------------------------------------------
alter table public.draft_batches add column if not exists undone_at timestamptz;
alter table public.draft_batches add column if not exists undone_by uuid references public.profiles (id) on delete set null;
create index if not exists draft_batches_undone_by_fk_idx on public.draft_batches (undone_by) where undone_by is not null;

-- 2. One entry ---------------------------------------------------------------------------------------------------------------
-- Returns the new version's id.
create or replace function public.revert_entry(card uuid, to_revision bigint, seen bigint, why text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  me     uuid := auth.uid();
  v_why  text := nullif(btrim(why), '');
  c      public.cards;
  old    public.card_revisions;
  live   public.card_revisions;
  b      public.game_blocks;
  d      public.drafts;
  rid    bigint;
  ename  text;
  whom   record;
begin
  select * into c from public.cards x where x.id = card;
  if me is null or c.id is null or not public.is_moderator(c.game_id) then
    raise exception 'Only this game''s moderators can put an entry back.' using errcode = 'P0001';
  end if;
  if char_length(v_why) > 300 then raise exception 'Say why in 300 characters or fewer.' using errcode = 'P0001'; end if;

  -- Locked before anything is read, so two put-backs of one entry are done one after the other.
  perform 1 from public.cards x where x.id = c.id for update;
  select * into old from public.card_revisions r where r.id = to_revision and r.card_id = c.id;
  if old.id is null then raise exception 'That isn''t a version of this entry.' using errcode = 'P0001'; end if;

  select * into b from public.game_blocks x where x.game_id = c.game_id and x.block_key = c.block_key;
  if b.page_key is null and exists (select 1 from public.drafts r where r.game_id = c.game_id and r.block_key = c.block_key
                                    and r.action = 'remove_block' and r.status = 'stable') then
    raise exception 'The Block this belongs to was deleted from the app.' using errcode = 'P0001';
  end if;

  perform 1 from public.card_pointers p where p.card_id = c.id for update;
  select r.* into live from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
  where p.card_id = c.id and p.channel = 'stable';
  if live.id is distinct from seen then
    raise exception 'It changed while you were looking. Look at it again first.' using errcode = 'P0001';
  end if;
  if live.content = old.content then raise exception 'That''s the version in the app now.' using errcode = 'P0001'; end if;

  if not public.count_write('put_back', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 entries put back an hour at most.' using errcode = 'P0001';
  end if;

  ename := coalesce(nullif(old.content ->> 'name', ''), c.slug);
  -- No Draft behind it: putting back earns nobody credit, and the credit of what's live again counts by itself.
  insert into public.card_revisions (card_id, content, game_version, summary, created_by)
  values (c.id, old.content, old.game_version, 'Put back: ' || coalesce(regexp_replace(old.summary, '^(Put back: )+', ''), ename), me)
  returning id into rid;
  insert into public.card_pointers (card_id, channel, revision_id, updated_by)
  values (c.id, 'stable', rid, me)
  on conflict (card_id, channel) do update
    set revision_id = excluded.revision_id, updated_by = excluded.updated_by, updated_at = now();

  select * into d from public.drafts x where x.id = live.draft_id;
  perform public.mod_note('entry_put_back', c.game_id, d.author_id, p_draft => d.id, p_ref => c.id::text, p_subject => ename, p_reason => v_why);

  -- A note must never undo it: one that can't be written is skipped, and logged.
  begin
    insert into public.chat_messages (game_id, author_id, body, block_key, thread_key, kind, event)
    values (c.game_id, me,
      left(ename || case when live.id is null then ' is back in the app.' else ' was put back to an earlier version.' end, 4000),
      b.page_key, 'card:' || c.id, 'system',
      jsonb_build_object('type', 'put_back', 'card', c.id, 'before', live.id, 'after', rid, 'version', old.id, 'reason', v_why));
  exception when others then
    raise warning 'Chat note for putting back entry % skipped: %', c.id, sqlerrm;
  end;

  -- Whoever's changes this takes out: those made after that version, with a part that's in the app now and won't be.
  -- One note each, never to yourself.
  if live.id is not null then
    begin
      for whom in
        select x.author_id, (array_agg(x.id order by v.id desc))[1] as draft
        from (select r.id, r.draft_id, public.entry_parts(r.content) as p, lag(public.entry_parts(r.content)) over (order by r.id) as before
              from public.card_revisions r where r.card_id = c.id and r.id >= old.id and r.id <= live.id) v
        join public.drafts x on x.id = v.draft_id
        cross join (select public.entry_parts(live.content) as p) l
        cross join (select public.entry_parts(old.content) as p) o
        where v.id > old.id and x.author_id is not null and x.author_id <> me
          and exists (
            select 1 from (select jsonb_object_keys(v.p) as k union select jsonb_object_keys(v.before)) ks
            where public.part_value(v.before -> ks.k) is distinct from public.part_value(v.p -> ks.k)
              and public.part_value(l.p -> ks.k) is not distinct from public.part_value(v.p -> ks.k)
              and public.part_value(o.p -> ks.k) is distinct from public.part_value(v.p -> ks.k))
        group by x.author_id
      loop
        insert into public.inbox (profile_id, game_id, type, payload)
        values (whom.author_id, c.game_id, 'entry_put_back', jsonb_strip_nulls(jsonb_build_object(
          'draft', whom.draft, 'card', c.id, 'entry', left(ename, 80), 'by', me, 'reason', v_why,
          'title', 'Your change to ' || left(ename, 80) || ' was taken out',
          'body', coalesce('“' || v_why || '”', 'A moderator put it back to an earlier version.') || ' Your version is kept.',
          'href', '/g/' || c.game_id || '/workshop?draft=' || whom.draft)));
      end loop;
    exception when others then
      raise warning 'Inbox notes for putting back entry % skipped: %', c.id, sqlerrm;
    end;
  end if;
  return rid;
end $$;
revoke execute on function public.revert_entry(uuid, bigint, bigint, text) from public, anon;
grant execute on function public.revert_entry(uuid, bigint, bigint, text) to authenticated;

-- 3. A whole sheet -------------------------------------------------------------------------------------------------------------
create or replace function public.undo_batch(batch uuid, why text) returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;
revoke execute on function public.undo_batch(uuid, text) from public, anon;
grant execute on function public.undo_batch(uuid, text) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  to_regprocedure('public.revert_entry(uuid, bigint, bigint, text)') is not null
    and to_regprocedure('public.undo_batch(uuid, text)') is not null                                                              as both_are_there,
  (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
     from unnest(array['public.revert_entry(uuid, bigint, bigint, text)', 'public.undo_batch(uuid, text)']) f)                    as signed_in_only,
  (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name = 'draft_batches'
     and column_name in ('undone_at', 'undone_by'))                                                                               as sheets_can_be_marked,
  not has_table_privilege('authenticated', 'public.card_pointers', 'insert, update, delete')
    and not has_table_privilege('authenticated', 'public.card_revisions', 'insert, update, delete')                              as never_by_hand,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'draft_batches' and cmd <> 'SELECT')           as sheets_only_through_functions;
