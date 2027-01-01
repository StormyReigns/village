-- Last changed by 20270123000000_put_back.sql
CREATE OR REPLACE FUNCTION public.revert_entry(card uuid, to_revision bigint, seen bigint, why text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
