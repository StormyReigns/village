-- Walkthroughs: room for a long guide, and "#" cards that point at a step (Build 59, 2026-12-29; docs/blocks/guides.md, "Walkthroughs").
-- Run in the SQL Editor as usual, BEFORE the site that goes with it is pushed. The site as it is keeps working after this.
-- Safe to run twice. If 20261220100000_limits.sql, 20261220200000_own_drafts.sql, 20261231500000_search.sql or
-- 20270104000000_limit_settings.sql is ever run again, run this one again after it.
--
-- 1. An update may be 20 KB. A walkthrough of 60 steps, 10 pictures and 5 videos is just over that, so a walkthrough may be 60 KB
--    (about 180 steps). Everything else stays at 20 KB, and a Block's setup at 200 KB. draft_room() is the one place that says so.
--    A walkthrough is known by its text starting with "[walkthrough]", the way a list starts with "[list]".
-- 2. "#Water Temple 3" in a chat is kept as <#game:card:id~step>. Searching the chats for the guide's name finds those messages too.
--
-- No new tables, no new rights for anyone, no content changed. The daily count of updates (300) is as it was.
-- To undo: run the four files named above again, in that order; then drop function public.draft_room(text, jsonb).
--          Undo only while no walkthrough over 20 KB is saved: the old rule would refuse to come back.

do $$
begin
  if to_regprocedure('public.limit_hold(text, uuid, text)') is null or to_regprocedure('public.own_draft(uuid, text, jsonb)') is null
     or to_regprocedure('public.chat_search_things(text, boolean)') is null then
    raise exception 'Run 20261220200000_own_drafts.sql, 20261231500000_search.sql and 20270104000000_limit_settings.sql first.';
  end if;
end $$;

-- 1. How big an update may be, in bytes -----------------------------------------------------------------------------------------
create or replace function public.draft_room(p_action text, p_content jsonb) returns int
language sql immutable parallel safe set search_path = public as $$
  select case
    when p_action = 'setup' then 200000
    when p_action = 'edit' and jsonb_path_exists(p_content, '$.sections[*] ? (@.text starts with "[walkthrough]")') then 60000
    else 20000 end
$$;
-- Whoever sends an update runs it, in the table's own check.
revoke execute on function public.draft_room(text, jsonb) from public, anon;
grant execute on function public.draft_room(text, jsonb) to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.draft_room(text, jsonb) to service_role; end if;
end $$;

alter table public.drafts drop constraint if exists drafts_content_size;
alter table public.drafts add constraint drafts_content_size check (octet_length(content::text) <= public.draft_room(action, content));

-- The three below are the live versions, with only the size changed.

-- Sending an update (20270104000000_limit_settings.sql).
create or replace function public.drafts_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.action = 'setup' then
    if octet_length(new.content::text) > 200000 then
      raise exception 'That setup is too big to send.' using errcode = 'P0001';
    end if;
  elsif octet_length(new.content::text) > public.draft_room(new.action, new.content) then
    raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
  end if;
  -- Batch rows keep their batch's limits; the SQL Editor and seeds (no one signed in) aren't counted.
  if new.batch_id is not null or auth.uid() is null then return new; end if;
  perform public.limit_hold('draft', new.author_id, new.game_id);
  return new;
end $$;

-- Sending a new version of your own (20261220200000_own_drafts.sql).
create or replace function public.own_draft(d uuid, what text, new_content jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  dr public.drafts%rowtype;
  nm text;
  page text;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into dr from public.drafts where id = d for update;
  if dr.id is null then raise exception 'That update no longer exists.' using errcode = 'P0001'; end if;
  if dr.author_id is distinct from me then
    raise exception 'Only the player who sent this update can change it.' using errcode = 'P0001';
  end if;
  if dr.status not in ('checking', 'open') or dr.decided_by is not null then
    raise exception 'This update has already been decided.' using errcode = 'P0001';
  end if;
  if dr.batch_id is not null then
    raise exception 'This update came in a sheet. Change the sheet instead.' using errcode = 'P0001';
  end if;
  select page_key into page from public.game_blocks where game_id = dr.game_id and block_key = dr.block_key;

  if what = 'withdraw' then
    update public.drafts set status = 'withdrawn', decided_by = me, decided_at = now(), decline_reason = null where id = d;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(dr.title || ' was withdrawn by its author.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      jsonb_build_object('type', 'withdrawn', 'draft', d, 'author', me));

  elsif what = 'replace' then
    if dr.action <> 'edit' then
      raise exception 'Only a fix or a new entry can be replaced.' using errcode = 'P0001';
    end if;
    if new_content is null or jsonb_typeof(new_content) <> 'object' then
      raise exception 'Send the new version.' using errcode = 'P0001';
    end if;
    nm := btrim(coalesce(new_content ->> 'name', ''));
    if char_length(nm) not between 1 and 120 then
      raise exception 'Names can be 1 to 120 characters.' using errcode = 'P0001';
    end if;
    if octet_length(new_content::text) > public.draft_room(dr.action, new_content) then
      raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
    end if;
    if not public.is_village_moderator() and not public.count_write('draft_replace', me, 300, interval '1 day') then
      raise exception 'That''s a lot of changes for one day. You can send more tomorrow.' using errcode = 'P0001';
    end if;
    -- The same Draft and talk, on the version it was written on (base_revision_id is left as it is).
    update public.drafts set content = new_content, title = nm, theory = coalesce(new_content ->> 'flag', '') = 'unconfirmed' where id = d;
    -- Votes were on the old version.
    delete from public.draft_votes where draft_id = d;
    delete from public.draft_shows where draft_id = d and player_id <> me;
    insert into public.chat_messages (game_id, author_id, body, block_key, linked_draft_id, thread_key, kind, event)
    values (dr.game_id, me, left(nm || ': its author sent a new version. Checks so far were cleared.', 4000), page, d,
      case when dr.card_id is null then 'draft:' || d else 'card:' || dr.card_id end, 'system',
      -- The version it replaces stays in the talk, so what was said about it still makes sense.
      jsonb_build_object('type', 'replaced', 'draft', d, 'author', me, 'was', dr.content));

  else
    raise exception 'Say withdraw or replace.' using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.own_draft(uuid, text, jsonb) from public, anon;
grant execute on function public.own_draft(uuid, text, jsonb) to authenticated;

-- Sending a sheet (20270104000000_limit_settings.sql).
CREATE OR REPLACE FUNCTION public.send_batch(g text, block text, title text, source text, rows jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me    uuid := auth.uid();
  bid   uuid;
  r     jsonb;
  name  text;
  card  uuid;
  rev   bigint;
  did   uuid;
  k     int := 0; -- which row of the sheet this is
  cards uuid[] := '{}';
begin
  if me is null then raise exception 'Sign in to send a batch.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = block) then
    raise exception 'That Block doesn''t exist.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(source, ''))) < 3 then
    raise exception 'Say where the sheet is from, so it can be credited.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then
    raise exception 'There are no rows to send.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(rows) > 200 then
    raise exception 'A batch holds 200 rows at most. Send the rest as another batch.' using errcode = 'P0001';
  end if;

  perform public.limit_hold('batch', me, g);

  insert into public.draft_batches (game_id, block_key, title, source, author_id)
  values (g, block, left(trim(title), 160), left(trim(source), 300), me)
  returning id into bid;

  for r in select * from jsonb_array_elements(rows) loop
    k := k + 1;
    if jsonb_typeof(r -> 'content') <> 'object' then
      raise exception 'A row is missing its content.' using errcode = 'P0001';
    end if;
    if octet_length((r -> 'content')::text) > public.draft_room('edit', r -> 'content') then
      raise exception 'A row is too long to send.' using errcode = 'P0001';
    end if;
    name := trim(coalesce(r -> 'content' ->> 'name', ''));
    if char_length(name) not between 1 and 120 then
      raise exception 'Every row needs a name of 1 to 120 characters ("%").', left(name, 40) using errcode = 'P0001';
    end if;
    card := nullif(r ->> 'card', '')::uuid;
    rev := nullif(r ->> 'revision', '')::bigint;
    if card is not null then
      if not exists (select 1 from public.cards c where c.id = card and c.game_id = g and c.block_key = block) then
        raise exception '"%" points at an entry that isn''t in this Block.', left(name, 40) using errcode = 'P0001';
      end if;
      if rev is null or not exists (select 1 from public.card_revisions cr where cr.id = rev and cr.card_id = card) then
        raise exception '"%" needs the version it was based on.', left(name, 40) using errcode = 'P0001';
      end if;
      if card = any(cards) then
        raise exception 'Two rows change the same entry ("%").', left(name, 40) using errcode = 'P0001';
      end if;
      cards := cards || card;
    end if;

    insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, source, theory, author_id, status, batch_id, created_at)
    values (g, block, card, case when card is null then null else rev end, 'fact', name, r -> 'content',
            left(coalesce(nullif(trim(r ->> 'source'), ''), trim(source)), 300),
            coalesce(r -> 'content' ->> 'flag', '') = 'unconfirmed', me, 'open', bid,
            now() + k * interval '1 microsecond')
    returning id into did;
    insert into public.draft_credits (draft_id, profile_id, role) values (did, me, 'author');
  end loop;
  return bid;
end $function$;
revoke execute on function public.send_batch(text, text, text, text, jsonb) from public, anon;
grant execute on function public.send_batch(text, text, text, text, jsonb) to authenticated;

-- 2. A "#" that points at a step counts as its guide -----------------------------------------------------------------------------
-- As in 20261231500000_search.sql, without the "~step". No message has one yet, so what's indexed already stays right.
create or replace function public.chat_search_things(body text, hidden boolean) returns text[]
language sql immutable parallel safe set search_path = public as $$
  select case when hidden or position('<#' in body) = 0 then '{}'::text[] else coalesce(
    (select array_agg(distinct m[1] || '|' || split_part(m[2], '~', 1))
     from regexp_matches(body, '<#([a-z0-9-]+):((?:card|draft|block|entry):[^>\s]+)>', 'g') m), '{}') end
$$;

-- 3. Readout: every line should say true ----------------------------------------------------------------------------------------
select
  public.draft_room('edit', '{"sections":[{"label":"Steps","text":"[walkthrough]\n## One"}]}') = 60000                 as walkthrough_60_kb,
  public.draft_room('edit', '{"sections":[{"label":"Steps","text":"Talk to them"}]}') = 20000                          as other_updates_20_kb,
  public.draft_room('setup', '{}') = 200000                                                                             as setups_200_kb,
  (select pg_get_constraintdef(oid) like '%draft_room%' from pg_constraint where conname = 'drafts_content_size')       as table_uses_it,
  (select bool_and(prosrc like '%draft_room%' and prosecdef) and count(*) = 3 from pg_proc
    where pronamespace = 'public'::regnamespace and proname in ('drafts_slow_down', 'own_draft', 'send_batch'))         as three_functions_use_it,
  not has_function_privilege('anon', 'public.own_draft(uuid, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.send_batch(text, text, text, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.draft_room(text, jsonb)', 'execute')                                 as closed_to_visitors,
  public.chat_search_things('see <#fw:card:abc~k3f9>', false) = array['fw|card:abc']                                    as step_cards_found_by_guide;
