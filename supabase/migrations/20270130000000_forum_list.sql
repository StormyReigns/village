-- A forum's list in one answer, and "Yours" in one answer (Build 77, slice 2; docs/forums.md, "Fewer trips"). Safe to run twice.
-- Run after 20270124000000, in the SQL Editor as usual, before the site that goes with it: today's site works before and after it.
-- It changes no row and no rule: two functions that only read.
--
-- 1. forum_list(scope, game, days, player): new. What the site asked in four or five questions: a forum's posts, each with its topic, author,
--    how many replies and reactions, who spoke last and when, its pin and whether it's answered; the forum's topics; and the names
--    of the entries its posts tag.
-- 2. my_chats(max_rows): the same chats and columns as today, and after them what each is about, its latest words and what in it
--    tags you. A chat you're only tagged in is listed too (today's site adds those itself, and still shows each once).
--
-- Both run as whoever asks (security invoker), so each table's own rules decide what's in the answer: a game taken down, made-up
-- villagers, your own marks and tags. Neither ever gives a removed message, a moderator included. Nothing in forum_list is about
-- the person asking (votes stay in chat_vote_counts), so the page may ask it before it knows who that is.
--
-- If 20261220100000_limits.sql is ever run again, run this again after it: it closes forum_list to visitors, which it doesn't know of.
-- If 20261222000000_chat_data.sql is, it stops at my_chats: run "drop function public.my_chats(int);" first, and this after.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.chat_thread_rows(text, text, text)') is null or to_regclass('public.pinned_posts') is null
     or to_regclass('public.chat_answers') is null
     or not exists (select 1 from pg_policies where tablename = 'chat_messages' and policyname = 'a game taken down has its chats closed') then
    raise exception 'Run the migrations before this one first (up to 20270124000000).';
  end if;
end $$;

-- 1. A forum's list ------------------------------------------------------------------------------------------------------
-- p_scope: 'game' (with p_game), 'site' or 'talk', one forum; 'games', every game's; 'everywhere', those and the other two; 'elsewhere',
--   every game's and the site's, only threads somebody answered.
-- p_days: only threads spoken in that lately. Null: the newest 200 posts whenever they were, the 200 older ones spoken in last, and the pins.
-- p_player: without anything the made-up villagers said, for staff seeing the site as a player does.
create or replace function public.forum_list(p_scope text, p_game text default null, p_days int default null, p_player boolean default false)
returns jsonb
language sql stable set search_path = public as $$
  with words as (
    -- The latest 1000 things said in posts. One part for each kind of place, so each can use its own index.
    (select m.id, m.thread_key from public.chat_messages m
     where p_scope = 'game' and m.scope = 'game' and m.game_id = p_game and m.thread_key like 'post:%' and m.removed_at is null
       and (p_days is null or m.created_at >= now() - make_interval(days => p_days))
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 1000)
    union all
    (select m.id, m.thread_key from public.chat_messages m
     where p_scope in ('site', 'talk') and m.scope = p_scope and m.scope <> 'game' and m.thread_key like 'post:%' and m.removed_at is null
       and (p_days is null or m.created_at >= now() - make_interval(days => p_days))
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 1000)
    union all
    (select m.id, m.thread_key from public.chat_messages m
     where p_scope in ('games', 'everywhere', 'elsewhere') and (m.scope = 'game' or p_scope = 'everywhere' or (p_scope = 'elsewhere' and m.scope = 'site'))
       and m.thread_key like 'post:%' and m.removed_at is null
       and (p_days is null or m.created_at >= now() - make_interval(days => p_days))
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 1000)
  ), newest as (
    (select m.id from public.chat_messages m
     where p_days is null and p_scope = 'game' and m.scope = 'game' and m.game_id = p_game and m.topic_id is not null and m.removed_at is null
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 200)
    union all
    (select m.id from public.chat_messages m
     where p_days is null and p_scope in ('site', 'talk') and m.scope = p_scope and m.scope <> 'game' and m.topic_id is not null and m.removed_at is null
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 200)
    union all
    (select m.id from public.chat_messages m
     where p_days is null and p_scope in ('games', 'everywhere') and (m.scope = 'game' or p_scope = 'everywhere') and m.topic_id is not null and m.removed_at is null
       and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
     order by m.id desc limit 200)
  ), pins as (
    select p.message_id as id, p.created_at, p.key is not null as starter from public.pinned_posts p
    where p_scope in ('game', 'site', 'talk') and p.scope = p_scope and p.game_id is not distinct from case when p_scope = 'game' then p_game end
      and p.unpinned_at is null
  ), spoken as (
    select t.id from (select w.id as said, substring(w.thread_key from '^post:([0-9]{1,18})$')::bigint as id from words w) t
    where t.id is not null and t.id not in (select n.id from newest n) and (p_scope <> 'elsewhere' or t.said <> t.id)
    group by t.id order by max(t.said) desc limit 200
  ), posts as (
    select m.id, m.body, m.spoiler, m.created_at, m.scope, m.game_id, m.author_id,
           a.username, a.display_name, a.avatar_url, t.key as topic, t.name as topic_name, t.kind as topic_kind,
           pin.created_at as pinned_at, pin.starter, said.replies, l.created_at as last_at, l.name as last_by,
           (select count(*) from public.chat_reactions r where r.message_id = m.id)::int as reactions,
           exists (select 1 from public.chat_answers b where b.post_id = m.id and not (p_player and exists (select 1 from public.chat_messages o
             where o.id = b.message_id and o.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff'))) as answered
    from (select id from newest union select id from spoken union select id from pins) k
    join public.chat_messages m on m.id = k.id
    left join pins pin on pin.id = m.id
    left join public.profiles a on a.id = m.author_id
    left join public.chat_topics t on t.id = m.topic_id
    cross join lateral (
      select count(*)::int as replies, max(r.id) as last_id from public.chat_messages r
      where r.thread_key = 'post:' || m.id and r.id <> m.id and r.removed_at is null
        and r.scope = m.scope and r.game_id is not distinct from m.game_id
        and not (p_player and r.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
    ) said
    left join lateral (
      select r.created_at, coalesce(nullif(p.display_name, ''), p.username) as name
      from public.chat_messages r left join public.profiles p on p.id = r.author_id where r.id = said.last_id
    ) l on true
    where m.removed_at is null
      and (p_scope = 'everywhere' or (m.scope = 'game' and (p_scope in ('games', 'elsewhere') or (p_scope = 'game' and m.game_id = p_game)))
        or (m.scope = 'site' and p_scope in ('site', 'elsewhere')) or (m.scope = 'talk' and p_scope = 'talk'))
      and not (p_player and m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
  ), tagged as (
    select distinct x.found[1]::uuid as card from posts p
    cross join lateral regexp_matches(p.body, '<#[a-z0-9-]+:card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>', 'g') as x(found)
    where not p.spoiler
  )
  select jsonb_build_object(
    'posts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'body', p.body, 'spoiler', p.spoiler, 'created_at', p.created_at, 'scope', p.scope, 'game_id', p.game_id,
        'topic', case when p.topic is not null then jsonb_build_object('key', p.topic, 'name', p.topic_name, 'kind', p.topic_kind) end,
        'author', jsonb_build_object('id', p.author_id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url),
        'replies', p.replies, 'last_at', coalesce(p.last_at, p.created_at), 'last_by', p.last_by, 'reactions', p.reactions,
        'pinned_at', p.pinned_at, 'starter', coalesce(p.starter, false), 'answered', p.answered)
      order by coalesce(p.last_at, p.created_at) desc, p.id desc) from posts p), '[]'),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'key', t.key, 'name', t.name) order by t.position, t.name)
      from public.chat_topics t where p_scope in ('game', 'site', 'talk') and t.scope = p_scope
        and (t.game_id is null or (p_scope = 'game' and t.game_id = p_game))), '[]'),
    'names', coalesce((select jsonb_agg(jsonb_build_object('game', c.game_id, 'card', c.id, 'name', v.content ->> 'name', 'spoiler', coalesce(v.content -> 'spoiler', 'false')))
      from tagged t join public.card_pointers cp on cp.card_id = t.card and cp.channel = 'stable'
      join public.cards c on c.id = cp.card_id join public.card_revisions v on v.id = cp.revision_id), '[]'))
$$;
revoke execute on function public.forum_list(text, text, int, boolean) from public;
-- Visitors read the forums too.
grant execute on function public.forum_list(text, text, int, boolean) to anon, authenticated;

-- 2. Yours ------------------------------------------------------------------------------------------------------------------
-- The first nine columns are as they were (20261222000000_chat_data.sql). Then:
--   fresh, tagged, fresh_from: how many tags and replies you haven't read there, whether one is a tag, and the oldest one.
--   looked: what it's about was looked up here. An entry by its address, a shared map or a sheet isn't: the site asks for those.
--   home: the chat it is now (an update's may have moved to its entry or Block). title, page: the entry, Block or update, and its
--     Page. Null when it's no longer there.
--   root: a post's first words and topic. last: the latest message. names: the entries and people that message tags.
drop function if exists public.my_chats(int);
create function public.my_chats(max_rows int default 50)
returns table (scope text, game_id text, thread_key text, follow text, posted boolean, last_read_id bigint,
               unread int, last_id bigint, last_at timestamptz,
               fresh int, tagged boolean, fresh_from bigint, looked boolean, home text, title text, page text, root jsonb, last jsonb, names jsonb)
language sql stable set search_path = public as $$
  with told as (
    select x.message_id, x.scope, x.game_id, x.thread_key, x.created_at, x.read_at is null as fresh, x.why <> 'reply' as tag
    from public.chat_mentions x where x.profile_id = auth.uid() order by x.message_id desc limit 200
  ), called as (
    select t.scope, t.game_id, t.thread_key, (count(*) filter (where t.fresh))::int as fresh, bool_or(t.fresh and t.tag) as tagged, bool_or(t.tag) as ever,
           min(t.message_id) filter (where t.fresh) as fresh_from, max(t.message_id) as last_id, max(t.created_at) as last_at
    from told t group by t.scope, t.game_id, t.thread_key
  ), marked as (
    select k.* from public.chat_thread_marks k
    where k.profile_id = auth.uid() and (k.follow in ('self', 'auto') or (k.posted and k.follow is distinct from 'off'))
  ), chats as (
    select k.scope, k.game_id, k.thread_key, k.follow, k.posted, k.last_read_id, true as mine, k.updated_at as since,
           c.fresh, c.tagged, c.fresh_from, null::bigint as told_id
    from marked k left join called c on c.scope = k.scope and c.game_id is not distinct from k.game_id and c.thread_key is not distinct from k.thread_key
    union all
    -- One you're only tagged in, or that answers you and you haven't read. No more of them than were asked for, unread first and then the
    -- newest: a moderator can be called into hundreds, and each is a chat to read.
    (select c.scope, c.game_id, c.thread_key, null, false, 0, false, c.last_at, c.fresh, c.tagged, c.fresh_from, c.last_id
    from called c where (c.fresh > 0 or c.ever) and not exists (
      select 1 from marked k where k.scope = c.scope and k.game_id is not distinct from c.game_id and k.thread_key is not distinct from c.thread_key)
     order by c.fresh > 0 desc, c.last_id desc limit least(greatest(coalesce(max_rows, 50), 1), 200))
  ), listed as (
    select c.*, case when c.mine then coalesce(s.unread, 0) else 0 end as unread, coalesce(s.last_id, c.told_id) as last_id,
           coalesce(s.last_at, case when not c.mine then c.since end) as last_at
    from chats c
    left join lateral (
      select count(*) filter (where m.id > c.last_read_id and m.kind = 'chat' and m.author_id <> auth.uid())::int as unread,
             max(m.id) as last_id, max(m.created_at) as last_at
      from (
        -- The messages chat_thread_rows gives, one part for each way they're kept so each is found by its index. That function looks at every
        -- message about an update in the game to find one entry's, and this asks for up to 200 chats.
        select m.* from public.chat_messages m where m.thread_key = c.thread_key
        union all
        select m.* from public.chat_messages m where c.thread_key is null and m.thread_key is null and m.linked_draft_id is null and m.scope = 'game' and m.game_id = c.game_id
        union all
        select m.* from public.chat_messages m where c.thread_key is null and m.thread_key is null and m.linked_draft_id is null and m.scope <> 'game' and m.scope = c.scope
        union all
        -- An entry's updates, and an update's messages from before chats had names. (The "offset 0" keeps it one look by name an update.)
        select m.* from public.drafts d cross join lateral (select o.* from public.chat_messages o where o.thread_key = 'draft:' || d.id offset 0) m
        where d.card_id = substring(c.thread_key from '^card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid
        union all
        select m.* from public.drafts d join public.chat_messages m on m.linked_draft_id = d.id and m.thread_key is null
        where d.card_id = substring(c.thread_key from '^card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid
        union all
        select m.* from public.chat_messages m
        where m.linked_draft_id = substring(c.thread_key from '^draft:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid and m.thread_key is null
      ) m
      where m.removed_at is null and m.scope = c.scope and m.game_id is not distinct from c.game_id
    ) s on true
    -- Who gets in: what's unread and aimed at you first, since the bubble counts it. They're still given newest first (the last line).
    order by coalesce(c.fresh, 0) > 0 desc, coalesce(s.last_at, c.since) desc, coalesce(s.last_id, c.told_id) desc nulls last
    limit least(greatest(coalesce(max_rows, 50), 1), 200)
  )
  select l.scope, l.game_id, l.thread_key, l.follow, l.posted, l.last_read_id, l.unread, l.last_id, l.last_at,
         coalesce(l.fresh, 0), coalesce(l.tagged, false), l.fresh_from,
         coalesce(u.id is not null or b.key is not null or k.id is not null, false),
         case when about.title is not null then h.key end, about.title, about.page,
         r.root, w.last, n.names
  from listed l
  -- What its key names: an entry, a Block or an update.
  left join lateral (select substring(l.thread_key from '^card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid as id) k on true
  left join lateral (select substring(l.thread_key from '^draft:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid as id) u on true
  left join lateral (select substring(l.thread_key from '^block:([^~]+)$') as key) b on true
  left join public.drafts d on d.id = u.id and d.game_id = l.game_id and d.status <> 'removed'
  -- Where its chat is now: draftThread in src/lib/threads.ts.
  left join lateral (select case
      when u.id is null then l.thread_key
      when d.id is null then null
      when d.card_id is not null then 'card:' || d.card_id
      when d.block_key <> '' and (d.action = 'setup' or (d.action in ('add_block', 'add_page') and d.status = 'stable')) then 'block:' || d.block_key
      else l.thread_key end as key, coalesce(k.id, d.card_id) as card) h on true
  left join lateral (
    select case when h.key like 'card:%' then e.name when h.key like 'block:%' then g.title when h.key like 'draft:%' then d.title end as title, g.page
    from (select 1) one
    left join lateral (
      select v.content ->> 'name' as name, c.block_key from public.cards c
      join public.card_pointers cp on cp.card_id = c.id and cp.channel = 'stable'
      join public.card_revisions v on v.id = cp.revision_id
      where c.id = h.card and c.game_id = l.game_id
    ) e on true
    left join lateral (
      select gb.title, ap.title as page from public.game_blocks gb
      join public.app_pages ap on ap.game_id = gb.game_id and ap.page_key = gb.page_key
      where gb.game_id = l.game_id and gb.block_key = case when h.key like 'card:%' then e.block_key when h.key like 'block:%' then substr(h.key, 7)
        when d.action = 'edit' then d.block_key end
    ) g on true
    -- An entry whose Block is on no Page isn't anywhere.
    where h.key like 'draft:%' or g.page is not null
  ) about on true
  left join lateral (
    select jsonb_build_object('body', left(m.body, 400), 'topic', case when t.key is not null then jsonb_build_object('key', t.key, 'name', t.name) end) as root
    from public.chat_messages m left join public.chat_topics t on t.id = m.topic_id
    where m.id = substring(l.thread_key from '^post:([0-9]{1,18})$')::bigint and m.removed_at is null
    -- Keeps it one look by number a chat: without it every message there is gets read.
    limit 1
  ) r on true
  left join public.chat_messages x on x.id = l.last_id and x.removed_at is null
  left join lateral (
    select jsonb_build_object('body', x.body, 'spoiler', x.spoiler, 'kind', x.kind, 'by', coalesce(nullif(p.display_name, ''), p.username),
      'pictures', case when jsonb_typeof(x.attachments) = 'array' then jsonb_array_length(x.attachments) else 0 end) as last
    from (select 1) one left join public.profiles p on p.id = x.author_id where x.id is not null
  ) w on true
  left join lateral (
    select jsonb_build_object(
      'cards', coalesce((select jsonb_agg(jsonb_build_object('game', c.game_id, 'card', c.id, 'name', v.content ->> 'name', 'spoiler', coalesce(v.content -> 'spoiler', 'false')))
        from public.card_pointers cp join public.cards c on c.id = cp.card_id join public.card_revisions v on v.id = cp.revision_id
        where cp.channel = 'stable' and cp.card_id in (
          select f.found[1]::uuid from regexp_matches(x.body, '<#[a-z0-9-]+:card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>', 'g') as f(found))), '[]'),
      'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name))
        from public.profiles p where p.id in (
          select f.found[1]::uuid from regexp_matches(x.body, '<@([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})>', 'g') as f(found))), '[]')) as names
    where not x.spoiler and x.body ~ '<[#@]'
  ) n on true
  order by coalesce(l.last_at, l.since) desc, l.last_id desc nulls last
$$;
revoke execute on function public.my_chats(int) from public, anon;
grant execute on function public.my_chats(int) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  has_function_privilege('anon', 'public.forum_list(text, text, int, boolean)', 'execute')
    and has_function_privilege('authenticated', 'public.forum_list(text, text, int, boolean)', 'execute')                as everyone_lists_a_forum,
  has_function_privilege('authenticated', 'public.my_chats(int)', 'execute')
    and not has_function_privilege('anon', 'public.my_chats(int)', 'execute')                                           as yours_is_for_villagers,
  (select bool_and(not p.prosecdef and p.provolatile = 's') and count(*) = 2 from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname in ('forum_list', 'my_chats'))                         as both_only_read_as_who_asks,
  jsonb_typeof(public.forum_list('site') -> 'posts') = 'array'
    and jsonb_array_length(public.forum_list('site') -> 'topics') > 0                                                   as it_answers;
