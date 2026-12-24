-- System lines in a game's forum (Build 32; docs/forums.md, "System lines"). Safe to run twice.
-- Run after 20261224000000_own_messages.sql, in the SQL Editor as usual. Nothing shows until something new happens:
-- what was published or reacted to before today makes no line.
--
--   busy comment  a message in any of a game's chats gets enough reactions from enough different people (its author's
--                 own don't count): one line, once per message ever.
--   win           a Draft goes live: one line naming its builders (draft_credits). A batch makes one line, however many
--                 rows it had. Removals and game settings make none.
--   milestone     a game passes a round number of live entries: one line per number, ever.
--
-- forum_line_rules() holds every threshold and limit; nothing else has a number in it.
--
-- How it works: triggers on chat_reactions, drafts and draft_batches put a row in forum_lines (a private list no client
-- can read or write), then post_forum_lines() posts what fits: at most 3 per game in any 24 hours, wins before busy
-- comments. The rest wait, and a timer (pg_cron, every 10 minutes) posts them as room opens; anything still waiting
-- after 2 days is dropped. A line whose message or entry was removed meanwhile is dropped too.
-- None of it can fail a reaction or a publish: each trigger is wrapped, and logs a warning instead.
--
-- A line is a chat_messages row of kind 'system' in a thread of its own, 'line:<id>'. So it can be reacted to, but it's
-- in nobody's chat: the unread counts, your chats, follows and the Workshop's chat never include it. Only a system
-- message may carry that key.
--
-- To stop the timer: select cron.unschedule('village-forum-lines');

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.remove_message(bigint)') is null or to_regprocedure('public.entry_parts(jsonb)') is null then
    raise exception 'Run 20261224000000_own_messages.sql and everything before it first.';
  end if;
end $$;

-- 1. Every threshold and limit ----------------------------------------------------------------------------------------
create or replace function public.forum_line_rules()
returns table (reactions int, people int, per_day int, stale interval, milestones int[])
language sql immutable set search_path = public as $$
  select 5,                    -- a busy comment has at least this many reactions...
         3,                    -- ...from at least this many different people
         3,                    -- lines per game in any 24 hours
         interval '2 days',    -- a line that waited longer than this is dropped
         array[100, 250, 500, 1000, 2500, 5000, 10000, 25000]  -- live entries worth a line
$$;
revoke execute on function public.forum_line_rules() from public, anon, authenticated;

-- 2. The list of lines: waiting, posted or dropped --------------------------------------------------------------------
create table if not exists public.forum_lines (
  id         bigint generated always as identity primary key,
  game_id    text not null references public.games (id) on delete cascade,
  kind       text not null check (kind in ('busy', 'win', 'milestone')),
  ref        text not null,   -- what it's about: a message's id, 'draft:<id>', 'batch:<id>' or the number passed
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null,
  event      jsonb not null,
  created_at timestamptz not null default now(),
  posted_at  timestamptz,
  dropped_at timestamptz,
  constraint forum_lines_once unique (game_id, kind, ref)
);
create index if not exists forum_lines_waiting_idx on public.forum_lines (game_id, id) where posted_at is null and dropped_at is null;
create index if not exists forum_lines_posted_idx on public.forum_lines (game_id, posted_at) where posted_at is not null;
alter table public.forum_lines enable row level security;
-- No policies: only the functions below read and write it.
revoke all on public.forum_lines from public, anon, authenticated;

-- A line's thread key, for system messages only.
alter table public.chat_messages drop constraint if exists chat_messages_thread_key_check;
alter table public.chat_messages add constraint chat_messages_thread_key_check
  check (thread_key is null or (char_length(thread_key) <= 200
         and (thread_key ~ '^(card|draft|block|entry|post):.+' or (thread_key ~ '^line:[0-9]+$' and kind = 'system'))));

-- 3. Posting what fits ------------------------------------------------------------------------------------------------
-- For one game, or every game with something waiting. Internal: the triggers and the timer call it.
create or replace function public.post_forum_lines(g text default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  r      record;
  game   text;
  l      public.forum_lines;
  room   int;
  posted int := 0;
begin
  select * into r from public.forum_line_rules();
  for game in select distinct w.game_id from public.forum_lines w
              where w.posted_at is null and w.dropped_at is null and (g is null or w.game_id = g) loop
    -- One at a time per game, so two can't both take the last place. If another is posting, the timer comes back.
    continue when not pg_try_advisory_xact_lock(hashtextextended('forum_lines:' || game, 0));
    update public.forum_lines w set dropped_at = now()
    where w.game_id = game and w.posted_at is null and w.dropped_at is null
      and (w.created_at < now() - r.stale
        or (w.kind = 'busy' and not exists (select 1 from public.chat_messages m where m.id::text = w.ref and m.removed_at is null))
        or (w.event ? 'draft' and not exists (
              select 1 from public.drafts d where d.id::text = w.event ->> 'draft' and d.status = 'stable'
                and (d.card_id is null or exists (select 1 from public.card_pointers p where p.card_id = d.card_id and p.channel = 'stable')))));
    select r.per_day - count(*) into room from public.forum_lines w
    where w.game_id = game and w.posted_at > now() - interval '24 hours';
    for l in select * from public.forum_lines w
             where w.game_id = game and w.posted_at is null and w.dropped_at is null
             order by (w.kind = 'busy'), w.id limit greatest(room, 0) loop
      begin
        insert into public.chat_messages (game_id, author_id, body, thread_key, kind, event)
        values (l.game_id, l.author_id, l.body, 'line:' || l.id, 'system', l.event);
        update public.forum_lines set posted_at = now() where id = l.id;
        posted := posted + 1;
      exception when others then
        raise warning 'Forum line % dropped: %', l.id, sqlerrm;
        update public.forum_lines set dropped_at = now() where id = l.id;
      end;
    end loop;
  end loop;
  return posted;
end $$;
revoke execute on function public.post_forum_lines(text) from public, anon, authenticated;

-- 4. Busy comments ----------------------------------------------------------------------------------------------------
create or replace function public.forum_busy_line() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m public.chat_messages;
  r record;
  n int;
  p int;
begin
  begin
    select * into m from public.chat_messages where id = new.message_id;
    if m.id is null or m.kind <> 'chat' or m.scope <> 'game' or m.removed_at is not null
       or exists (select 1 from public.forum_lines w where w.game_id = m.game_id and w.kind = 'busy' and w.ref = m.id::text) then
      return new;
    end if;
    select * into r from public.forum_line_rules();
    -- Two reactions at the same moment count each other.
    perform pg_advisory_xact_lock(hashtextextended('forum_busy:' || m.id, 0));
    select count(*), count(distinct x.profile_id) into n, p
    from public.chat_reactions x where x.message_id = m.id and x.profile_id <> m.author_id;
    if n < r.reactions or p < r.people then return new; end if;
    insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
    values (m.game_id, 'busy', m.id::text, m.author_id, 'A comment is getting attention.',
            jsonb_build_object('type', 'busy', 'message', m.id))
    on conflict on constraint forum_lines_once do nothing;
    if found then perform public.post_forum_lines(m.game_id); end if;
  exception when others then
    raise warning 'Busy line for message % skipped: %', new.message_id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.forum_busy_line() from public, anon, authenticated;
drop trigger if exists chat_reactions_busy_line on public.chat_reactions;
create trigger chat_reactions_busy_line after insert on public.chat_reactions
  for each row execute function public.forum_busy_line();

-- 5. Wins -------------------------------------------------------------------------------------------------------------
-- Some Drafts' builders, their authors first, as ids (the site shows each one's name as it is now).
create or replace function public.forum_line_builders(ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(b.who order by b.first, b.who), '[]'::jsonb) from (
    select x.who, min(x.rank) as first from (
      select d.author_id as who, 0 as rank from public.drafts d where d.id = any(ids)
      union all
      select c.profile_id, 1 from public.draft_credits c where c.draft_id = any(ids)) x
    group by x.who) b
$$;
revoke execute on function public.forum_line_builders(uuid[]) from public, anon, authenticated;

-- One published Draft's line. `parts`: what a fix changed, as entry_parts names them ('icon', 'stats:hp').
create or replace function public.forum_win(d public.drafts, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
declare
  was   jsonb;
  live  jsonb;
  parts jsonb;
  name  text;
  fresh boolean;
begin
  if d.action = 'edit' then
    fresh := d.base_revision_id is null;
    select r.content into live from public.card_pointers p join public.card_revisions r on r.id = p.revision_id
    where p.card_id = d.card_id and p.channel = 'stable';
    name := case when coalesce(live ->> 'spoiler', '') = 'true' then 'A spoiler entry' else coalesce(nullif(live ->> 'name', ''), d.title) end;
    if not fresh then
      select r.content into was from public.card_revisions r where r.id = d.base_revision_id;
      select jsonb_agg(x.k order by x.k) into parts from (
        select k from (select jsonb_object_keys(public.entry_parts(was)) as k union select jsonb_object_keys(public.entry_parts(d.content))) a
        where k not in ('order', 'wiki', 'spoiler', 'flag', 'source')
          and public.part_value(public.entry_parts(was) -> k) is distinct from public.part_value(public.entry_parts(d.content) -> k)
        limit 40) x;
    end if;
  else
    fresh := d.action <> 'setup';
    select b.title into name from public.game_blocks b where b.game_id = d.game_id and b.block_key = d.block_key;
  end if;
  insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
  values (d.game_id, 'win', p_ref, d.author_id, left(coalesce(name, d.title) || ' went live.', 4000),
          jsonb_build_object('type', 'win', 'draft', d.id, 'action', d.action, 'isNew', fresh,
                             'parts', coalesce(parts, '[]'::jsonb), 'builders', public.forum_line_builders(array[d.id])))
  on conflict on constraint forum_lines_once do nothing;
end $$;
revoke execute on function public.forum_win(public.drafts, text) from public, anon, authenticated;

-- The highest round number a game has passed, if it's new. Lower ones it jumped over get no line.
create or replace function public.forum_milestone(g text, who uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n   int;
  top int;
begin
  select count(*) into n from public.card_pointers p join public.cards c on c.id = p.card_id
  where c.game_id = g and p.channel = 'stable';
  select max(m) into top from public.forum_line_rules() r, unnest(r.milestones) m where m <= n;
  if top is null or exists (select 1 from public.forum_lines w where w.game_id = g and w.kind = 'milestone' and w.ref::int >= top) then return; end if;
  insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
  values (g, 'milestone', top::text, who, top || ' entries are live.', jsonb_build_object('type', 'milestone', 'count', top))
  on conflict on constraint forum_lines_once do nothing;
end $$;
revoke execute on function public.forum_milestone(text, uuid) from public, anon, authenticated;

create or replace function public.forum_draft_line() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.forum_win(new, 'draft:' || new.id);
    if new.action = 'edit' then perform public.forum_milestone(new.game_id, new.author_id); end if;
    perform public.post_forum_lines(new.game_id);
  exception when others then
    raise warning 'Forum line for Draft % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.forum_draft_line() from public, anon, authenticated;
drop trigger if exists drafts_forum_line on public.drafts;
create trigger drafts_forum_line after update of status on public.drafts
  for each row when (new.status = 'stable' and old.status is distinct from 'stable' and new.batch_id is null
                     and new.action in ('edit', 'setup', 'add_block', 'add_page'))
  execute function public.forum_draft_line();

-- A batch: one line for all of it (its rows make none of their own). With one row, it reads like a single Draft.
create or replace function public.forum_batch_line() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ids uuid[];
  d   public.drafts;
begin
  begin
    select array_agg(x.id) into ids from public.drafts x where x.batch_id = new.id and x.status = 'stable';
    if ids is null then return new; end if;
    if cardinality(ids) = 1 then
      select * into d from public.drafts where id = ids[1];
      perform public.forum_win(d, 'batch:' || new.id);
    else
      insert into public.forum_lines (game_id, kind, ref, author_id, body, event)
      values (new.game_id, 'win', 'batch:' || new.id, new.author_id, cardinality(ids) || ' entries went live.',
              jsonb_build_object('type', 'win', 'batch', new.id, 'block', new.block_key, 'count', cardinality(ids),
                                 'builders', public.forum_line_builders(ids)))
      on conflict on constraint forum_lines_once do nothing;
    end if;
    perform public.forum_milestone(new.game_id, new.author_id);
    perform public.post_forum_lines(new.game_id);
  exception when others then
    raise warning 'Forum line for batch % skipped: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.forum_batch_line() from public, anon, authenticated;
drop trigger if exists batches_forum_line on public.draft_batches;
create trigger batches_forum_line after update of status on public.draft_batches
  for each row when (new.status = 'stable' and old.status is distinct from 'stable')
  execute function public.forum_batch_line();

-- 6. What each game has already passed, kept as dropped so it's never celebrated late ---------------------------------
insert into public.forum_lines (game_id, kind, ref, author_id, body, event, dropped_at)
select x.game_id, 'milestone', m::text, x.who, m || ' entries are live.', jsonb_build_object('type', 'milestone', 'count', m), now()
from (select c.game_id, count(*) as n,
             (select d.author_id from public.drafts d where d.game_id = c.game_id order by d.created_at limit 1) as who
      from public.card_pointers p join public.cards c on c.id = p.card_id where p.channel = 'stable' group by c.game_id) x,
     public.forum_line_rules() r, unnest(r.milestones) m
where m <= x.n and x.who is not null
on conflict on constraint forum_lines_once do nothing;

-- 7. The timer: every 10 minutes, for lines that had to wait -----------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('village-forum-lines', '*/10 * * * *', 'select public.post_forum_lines()') $c$;
  end if;
end $$;

-- 8. Readout (every column should say true) ---------------------------------------------------------------------------
select
  (select relrowsecurity from pg_class where oid = 'public.forum_lines'::regclass)
    and not has_table_privilege('anon', 'public.forum_lines', 'select')
    and not has_table_privilege('authenticated', 'public.forum_lines', 'select')
    and not has_table_privilege('authenticated', 'public.forum_lines', 'insert')                    as list_is_private,
  (select count(*) = 3 from pg_trigger where not tgisinternal
     and tgname in ('chat_reactions_busy_line', 'drafts_forum_line', 'batches_forum_line'))         as triggers_there,
  (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('forum_line_rules', 'post_forum_lines', 'forum_busy_line', 'forum_line_builders', 'forum_win',
                        'forum_milestone', 'forum_draft_line', 'forum_batch_line'))                 as nobody_can_call_them,
  not exists (select 1 from public.chat_messages where thread_key like 'line:%' and kind <> 'system') as only_the_village_writes_lines,
  not exists (select 1 from public.forum_lines where posted_at is null and dropped_at is null)      as nothing_waiting;
