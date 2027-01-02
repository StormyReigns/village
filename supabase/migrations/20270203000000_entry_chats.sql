-- Entries' own chats that hold a poll or a picture, for the front page (Build 93; docs/home.md, "An entry's chat"). Safe to run twice.
-- Run after 20270202000000, in the SQL Editor as usual, before the site that goes with it: today's site works before and after it, and
-- the new one shows no such chats until it has run.
-- It changes no row and no rule: two indexes, and one function that only reads.
--
-- entry_chats(days, each): chats spoken in lately in the launched games, newest talk first. Up to 12 a game (24 if asked), 60 in all, one from each
--   game before a second from any; the site picks 12 of them. One line a chat: the entry's name and Page, the newest poll or picture in it (not one
--   marked as a spoiler), how many have answered since, and who spoke last and when.
--   Left out: chats with only words, entries marked as spoilers, entries that are in no app now or on no Page, games still being built or taken
--   down, a walkthrough's steps (each has a chat of its own), and everything the made-up villagers said. A picture staff took down or swapped
--   doesn't count as one; one that's only blurred while they look does, blurred as everywhere.
--   keys: the names its messages are kept under, from that poll or picture on: an entry's chat holds what was said about its updates too, a
--   declined one's included, as the chat itself does.
--
-- It runs as whoever asks (security invoker), so each table's own rules decide what's in the answer. It never gives a removed message or one
-- that's held, staff included. Nothing in it is about the person asking, so one answer serves everyone.
--
-- If 20261220100000_limits.sql is ever run again, run this again after it: it closes entry_chats to visitors, which it doesn't know of.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.forum_list(text, text, int, boolean)') is null or to_regprocedure('public.pictures_out()') is null
     or not exists (select 1 from pg_attribute where attrelid = 'public.chat_messages'::regclass and attname = 'held_at' and not attisdropped) then
    raise exception 'Run the migrations before this one first (up to 20270130000000_forum_list.sql).';
  end if;
end $$;

-- 1. What's said in entries' chats, by game and time, and the polls and pictures by chat -------------------------------------
create index if not exists chat_entry_talk_idx on public.chat_messages (game_id, created_at desc)
  where scope = 'game' and kind = 'chat' and removed_at is null and held_at is null
    and (thread_key like 'card:%' or thread_key like 'draft:%' or (thread_key is null and linked_draft_id is not null))
    and (thread_key is null or thread_key not like '%~%');
create index if not exists chat_holds_idx on public.chat_messages (thread_key, id desc)
  where scope = 'game' and kind = 'chat' and removed_at is null and held_at is null and not spoiler and (poll is not null or attachments is not null);

-- 2. The chats --------------------------------------------------------------------------------------------------------------
-- p_days: only chats spoken in that lately (14 when not said, a year at most). p_each: this many from each game at most.
-- It looks at the newest 2000 things said in each game's entry chats in those days, so one busy game never uses up another's room.
create or replace function public.entry_chats(p_days int default 14, p_each int default 12)
returns jsonb
language sql stable set search_path = public as $$
  with talk as (
    select g.id as game_id, r.id, r.thread_key, r.linked_draft_id from public.games g
    cross join lateral (
      select m.id, m.thread_key, m.linked_draft_id from public.chat_messages m
      where m.game_id = g.id and m.scope = 'game' and m.kind = 'chat' and m.removed_at is null and m.held_at is null
        and (m.thread_key like 'card:%' or m.thread_key like 'draft:%' or (m.thread_key is null and m.linked_draft_id is not null))
        and (m.thread_key is null or m.thread_key not like '%~%')
        and m.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 14), 1), 365))
        and not (m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
      order by m.created_at desc limit 2000
    ) r
    where g.status in ('prelaunch', 'launch', 'live')
  ), named as (
    -- Each way a chat is named, once, before asking whose it is.
    select game_id, thread_key, linked_draft_id, max(id) as last_id from talk group by 1, 2, 3
  ), about as (
    select n.game_id, n.last_id, coalesce(substring(n.thread_key from '^card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid, d.card_id) as card
    from named n
    left join public.drafts d on d.game_id = n.game_id and d.status <> 'removed' and d.id = case when n.thread_key is null then n.linked_draft_id
      else substring(n.thread_key from '^draft:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid end
  ), entries as (
    -- Only where the entry is that game's own.
    select c.id as card, c.game_id, max(a.last_id) as last_id, v.content ->> 'name' as name, p.title as page
    from about a
    join public.cards c on c.id = a.card and c.game_id = a.game_id
    join public.card_pointers cp on cp.card_id = c.id and cp.channel = 'stable'
    join public.card_revisions v on v.id = cp.revision_id
    join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key
    join public.app_pages p on p.game_id = b.game_id and p.page_key = b.page_key
    where coalesce(v.content ->> 'spoiler', 'false') <> 'true' and coalesce(v.content ->> 'header', 'false') <> 'true'
      and coalesce(v.content ->> 'name', '') <> ''
    group by c.id, c.game_id, v.id, p.game_id, p.page_key
  ), gone as materialized (
    select o.ref from public.pictures_out() o where o.state in ('removed', 'swapped')
  ), held as (
    select e.*, h.id, row_number() over (partition by e.game_id order by e.last_id desc) as nth
    from entries e
    cross join lateral (
      -- One part for each way they're kept, so each is found by its index.
      select x.id from (
        select m.* from public.chat_messages m where m.thread_key = 'card:' || e.card
        union all
        select m.* from public.drafts d join public.chat_messages m on m.thread_key = 'draft:' || d.id
        where d.card_id = e.card and d.game_id = e.game_id and d.status <> 'removed'
        union all
        select m.* from public.drafts d join public.chat_messages m on m.linked_draft_id = d.id and m.thread_key is null
        where d.card_id = e.card and d.game_id = e.game_id and d.status <> 'removed'
      ) x
      where x.scope = 'game' and x.game_id = e.game_id and x.kind = 'chat' and x.removed_at is null and x.held_at is null and not x.spoiler
        and (x.poll is not null or x.attachments is not null)
        -- The first picture is the one a card shows.
        and (x.poll is not null or not exists (select 1 from gone o where o.ref = 'chat-images/' || (x.attachments -> 0 ->> 'path')))
        and not (x.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
      order by x.id desc limit 1
    ) h
  ), picked as (
    select * from held where nth <= least(greatest(coalesce(p_each, 12), 1), 24) order by nth, last_id desc limit 60
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'card', t.card, 'game_id', t.game_id, 'name', t.name, 'page', t.page, 'keys', coalesce(to_jsonb(s.keys), '[]'),
      'body', m.body, 'created_at', m.created_at,
      'author', jsonb_build_object('id', m.author_id, 'username', a.username, 'display_name', a.display_name, 'avatar_url', a.avatar_url),
      'replies', s.replies, 'last_at', l.created_at, 'last_by', case when s.replies > 0 then coalesce(nullif(b.display_name, ''), b.username) end)
    order by t.last_id desc), '[]')
  from picked t
  cross join lateral (
    select count(*) filter (where x.id <> t.id)::int as replies, array_agg(distinct x.thread_key) filter (where x.thread_key is not null) as keys
    from (
      select m.* from public.chat_messages m where m.thread_key = 'card:' || t.card and m.id >= t.id
      union all
      select m.* from public.drafts d join public.chat_messages m on m.thread_key = 'draft:' || d.id and m.id >= t.id
      where d.card_id = t.card and d.game_id = t.game_id and d.status <> 'removed'
      union all
      select m.* from public.drafts d join public.chat_messages m on m.linked_draft_id = d.id and m.thread_key is null and m.id >= t.id
      where d.card_id = t.card and d.game_id = t.game_id and d.status <> 'removed'
    ) x
    where x.scope = 'game' and x.game_id = t.game_id and x.kind = 'chat' and x.removed_at is null and x.held_at is null
      and not (x.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
  ) s
  join public.chat_messages m on m.id = t.id
  join public.chat_messages l on l.id = t.last_id
  left join public.profiles a on a.id = m.author_id
  left join public.profiles b on b.id = l.author_id
$$;
revoke execute on function public.entry_chats(int, int) from public;
-- Visitors read the front page too.
grant execute on function public.entry_chats(int, int) to anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  has_function_privilege('anon', 'public.entry_chats(int, int)', 'execute')
    and has_function_privilege('authenticated', 'public.entry_chats(int, int)', 'execute')                 as everyone_may_ask,
  (select not p.prosecdef and p.provolatile = 's' from pg_proc p where p.oid = 'public.entry_chats(int, int)'::regprocedure) as it_only_reads_as_who_asks,
  to_regclass('public.chat_holds_idx') is not null and to_regclass('public.chat_entry_talk_idx') is not null as its_indexes_are_there,
  jsonb_typeof(public.entry_chats()) = 'array'                                                             as it_answers;
