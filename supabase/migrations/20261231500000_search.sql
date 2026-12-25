-- One search across every chat (Build 41; docs/forums.md, "Search"). Safe to run twice.
-- Run after 20261231400000_pins_and_saves.sql, in the SQL Editor as usual. It adds indexes and functions only: no table, rule
-- or message changes, and nothing shows until the new code is live. Rerunning 20261220100000_limits.sql stops visitors (signed
-- out) searching: run this again after it.
--
--   chat_search_plain    words as they're compared: small letters, no accents, no apostrophes, no punctuation.
--   chat_search_words    a message's words, ready to look up. A spoiler's hidden words aren't in it (a spoiler post's title is,
--                        since everyone sees that). Codes for # and @, and web addresses, aren't words.
--   chat_search_things   the entries and Blocks a message names with "#", so searching "Kokiri Sword" finds "#Kokiri Sword".
--   search_chats         what the site calls, signed in or not: messages and posts with every word typed, the last one or any
--                        other half typed.
--
-- Why search_chats runs as the owner: under the players' own reading rules Postgres won't use a word index, and would read
-- every message on every search. So the rules are written out inside it instead, and are stricter than reading:
--   hidden and taken-down messages: never, not even for moderators. Nor replies under a post that's gone.
--   made-up (seed) messages, and replies under a made-up post: the Village's staff only, as everywhere (seed_show changes both).
--   spoilers: a hidden message only by its post's title. Talk about a spoiler entry, or under a spoiler post, only in the games
--             the player has spoilers showing in.
--   Saved messages, the Staff room and a message's earlier words are other tables: this never looks at them.

do $$
begin
  if to_regclass('public.chat_saves') is null or to_regprocedure('public.is_seed(uuid)') is null
     or to_regprocedure('public.is_staff()') is null then
    raise exception 'Run 20261231400000_pins_and_saves.sql and everything before it first.';
  end if;
end $$;

-- 1. Words ------------------------------------------------------------------------------------------------------------
create or replace function public.chat_search_plain(t text) returns text
language sql immutable parallel safe set search_path = public as $$
  select regexp_replace(regexp_replace(regexp_replace(
    lower(normalize(coalesce(t, ''), NFKD)), '[\u0300-\u036f]', '', 'g'), '[''’]', '', 'g'), '[!-/:-@\[-`{-~]+', ' ', 'g')
$$;

-- Each word as it's written (so half a word finds it) and in its plain form (so "swords" finds "sword").
create or replace function public.chat_search_words(body text, hidden boolean, post boolean) returns tsvector
language sql immutable parallel safe set search_path = public as $$
  select to_tsvector('pg_catalog.simple', w.t) || to_tsvector('pg_catalog.english', w.t)
  from (select public.chat_search_plain(regexp_replace(
    case when not hidden then body when post then split_part(body, E'\n', 1) else '' end,
    '<[#@][^>\s]+>|https?://\S+', ' ', 'g')) as t) w
$$;

create or replace function public.chat_search_things(body text, hidden boolean) returns text[]
language sql immutable parallel safe set search_path = public as $$
  select case when hidden or position('<#' in body) = 0 then '{}'::text[] else coalesce(
    (select array_agg(distinct m[1] || '|' || m[2])
     from regexp_matches(body, '<#([a-z0-9-]+):((?:card|draft|block|entry):[^>\s]+)>', 'g') m), '{}') end
$$;
revoke execute on function public.chat_search_plain(text), public.chat_search_words(text, boolean, boolean),
  public.chat_search_things(text, boolean) from public, anon;
-- Whoever writes a message or an entry runs these, to keep the indexes up to date.
grant execute on function public.chat_search_plain(text), public.chat_search_words(text, boolean, boolean),
  public.chat_search_things(text, boolean) to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.chat_search_plain(text), public.chat_search_words(text, boolean, boolean),
      public.chat_search_things(text, boolean) to service_role;
  end if;
end $$;

-- 2. Indexes ----------------------------------------------------------------------------------------------------------
create index if not exists chat_search_words_idx on public.chat_messages
  using gin (public.chat_search_words(body, spoiler, topic_id is not null)) where removed_at is null and kind = 'chat';
create index if not exists chat_search_things_idx on public.chat_messages
  using gin (public.chat_search_things(body, spoiler)) where removed_at is null and kind = 'chat';
-- Entries' names, for messages that name them with "#".
create index if not exists card_names_search_idx on public.card_revisions
  using gin (public.chat_search_words(content ->> 'name', false, false));

-- 3. The search -------------------------------------------------------------------------------------------------------
-- p_words   what's typed (8 words at most count)
-- p_here    the place you're in, first in the list: a game's id, '_site' or '_talk'
-- p_only    just this place
-- p_open    the games the player has spoilers showing in
-- p_answered  only a best answer, or a post that has one;  p_things  only messages with a "#" card;  p_from  only this person's
create or replace function public.search_chats(p_words text, p_here text default null, p_only text default null,
  p_open text[] default '{}', p_answered boolean default false, p_things boolean default false, p_from uuid default null)
returns table (id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text,
  body text, spoiler boolean, best boolean, answered boolean, created_at timestamptz,
  author_id uuid, username text, display_name text, avatar_url text, picture text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  q       tsquery;
  one     tsquery;
  w       text;
  typed   text := btrim(public.chat_search_plain(left(p_words, 200)));
  named   text[];
  opened  text[] := coalesce(p_open, '{}');
  seed_ok boolean := public.is_staff() or not exists (
    select 1 from pg_policies x where x.schemaname = 'public' and x.tablename = 'chat_messages' and x.policyname = 'seed messages are for staff');
begin
  if char_length(coalesce(typed, '')) < 2 then return; end if;
  for w in select left(x, 40) from unnest((regexp_split_to_array(typed, '\s+'))[1:8]) x where x <> '' loop
    one := to_tsquery('pg_catalog.simple', '''' || replace(w, '\', '') || ''':*') || plainto_tsquery('pg_catalog.english', w);
    if numnode(one) > 0 then q := case when q is null then one else q && one end; end if;
  end loop;
  if q is null then return; end if;

  -- The entries and Blocks called this, as a message's "#" codes name them. A spoiler's name finds nothing.
  with cards as (
    select c.id, c.game_id from public.card_revisions r
    join public.card_pointers p on p.revision_id = r.id and p.channel = 'stable'
    join public.cards c on c.id = r.card_id
    where public.chat_search_words(r.content ->> 'name', false, false) @@ q
      and ((r.content ->> 'spoiler') is distinct from 'true' or c.game_id = any(opened))
    limit 300)
  select array_agg(n.k) into named from (
    select c.game_id || '|card:' || c.id as k from cards c
    union all select d.game_id || '|draft:' || d.id from public.drafts d join cards c on c.id = d.card_id
    union all select b.game_id || '|block:' || b.block_key from public.game_blocks b
      where public.chat_search_words(b.title, false, false) @@ q) n;
  named := coalesce(named, '{}');

  return query
  with hit as (
    select m.id, m.scope, m.game_id, m.thread_key, m.linked_draft_id, m.topic_id, m.body, m.spoiler, m.created_at, m.author_id,
           case when m.scope = 'game' then m.game_id else '_' || m.scope end as place,
           exists (select 1 from public.chat_answers a where a.message_id = m.id) as best
    from public.chat_messages m
    where m.removed_at is null and m.kind = 'chat'
      and (public.chat_search_words(m.body, m.spoiler, m.topic_id is not null) @@ q
           or public.chat_search_things(m.body, m.spoiler) && named)
      and (p_only is null or case when m.scope = 'game' then m.game_id else '_' || m.scope end = p_only)
      and (p_from is null or m.author_id = p_from)
      and (not coalesce(p_things, false) or public.chat_search_things(m.body, m.spoiler) <> '{}')
      and (not coalesce(p_answered, false) or exists (select 1 from public.chat_answers a where a.message_id = m.id or a.post_id = m.id))
      and (seed_ok or not public.is_seed(m.author_id))
      -- A game still being built is found only from inside it.
      and (m.scope <> 'game' or m.game_id in (p_here, p_only)
           or exists (select 1 from public.games g where g.id = m.game_id and g.status <> 'draft'))
    order by (case when m.scope = 'game' then m.game_id else '_' || m.scope end) is not distinct from p_here desc,
             exists (select 1 from public.chat_answers a where a.message_id = m.id) desc, m.id desc
    limit 200
  ), at as (  -- the Draft its chat began as, if any
    select h.*, coalesce(h.thread_key, 'draft:' || h.linked_draft_id) as stored,
           case when h.thread_key ~ '^draft:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then substr(h.thread_key, 7)::uuid
                when h.thread_key is null then h.linked_draft_id end as draft_id,
           case when h.thread_key ~ '^post:[0-9]{1,18}$' then substr(h.thread_key, 6)::bigint end as post_id
    from hit h
  ), home as (  -- the one chat it's in now: an entry's, a Block's, a waiting update's, a post's, or the Workshop's
    select x.*, d.id as waiting, d.title as draft_title, d.status as draft_status, d.content as draft_content,
           case when x.stored like 'card:%' then substr(x.stored, 6)
                when d.card_id is not null then d.card_id::text
                when x.stored like 'entry:%.%' then (select c.id::text from public.cards c where c.game_id = x.game_id
                  and c.block_key = split_part(substr(x.stored, 7), '.', 1) and c.slug = substr(x.stored, 8 + char_length(split_part(substr(x.stored, 7), '.', 1))) limit 1)
           end as card,
           case when x.stored like 'block:%' then substr(x.stored, 7)
                when d.card_id is null and (d.action = 'setup' or (d.action in ('add_block', 'add_page') and d.status = 'stable')) then d.block_key
           end as block
    from at x left join public.drafts d on d.id = x.draft_id and d.game_id = x.game_id
  )
  select h.id, h.scope, h.game_id,
         case when h.card is not null then 'card:' || h.card when h.block is not null then 'block:' || h.block else h.stored end,
         case when h.post_id is not null then split_part(p.body, E'\n', 1)
              when h.card is not null then e.content ->> 'name'
              when h.block is not null then coalesce(b.title, h.block)
              else h.draft_title end,
         t.key, t.name,
         case when h.spoiler then split_part(h.body, E'\n', 1) else h.body end,
         h.spoiler, h.best,
         h.post_id is not null and exists (
           select 1 from public.chat_answers a join public.chat_messages r on r.id = a.message_id
           where a.post_id = h.post_id and r.removed_at is null and (seed_ok or not public.is_seed(r.author_id))),
         h.created_at, h.author_id, u.username, u.display_name, u.avatar_url,
         to_jsonb(u) ->> 'picture'  -- empty until 20261125000000_profile_pictures.sql has been run
  from home h
  join public.profiles u on u.id = h.author_id
  left join public.chat_messages p on p.id = h.post_id and p.topic_id is not null and p.removed_at is null and (seed_ok or not public.is_seed(p.author_id))
  left join public.chat_topics t on t.id = p.topic_id
  left join lateral (
    select r.content from public.card_pointers k join public.card_revisions r on r.id = k.revision_id
    where k.channel = 'stable' and k.card_id::text = h.card) e on h.card is not null
  left join public.game_blocks b on b.game_id = h.game_id and b.block_key = h.block
  where case
    when h.post_id is not null then p.id is not null and (p.id = h.id or not p.spoiler or h.game_id = any(opened))
    when h.stored is null then h.scope = 'game'
    when h.card is not null then e.content is not null and ((e.content ->> 'spoiler') is distinct from 'true' or h.game_id = any(opened))
    when h.block is not null then b.block_key is not null
    else h.waiting is not null and h.draft_status <> 'removed'
         and ((h.draft_content ->> 'spoiler') is distinct from 'true' or h.game_id = any(opened)) end
  order by h.place is not distinct from p_here desc, h.best desc, h.id desc
  limit 30;
end $$;
-- Visitors search too: the chats are open to read.
revoke execute on function public.search_chats(text, text, text, text[], boolean, boolean, uuid) from public;
grant execute on function public.search_chats(text, text, text, text[], boolean, boolean, uuid) to anon, authenticated;

-- 4. Readout (every column should say true) ---------------------------------------------------------------------------
select
  (select count(*) = 3 from pg_index i join pg_class c on c.oid = i.indexrelid
     where c.relname in ('chat_search_words_idx', 'chat_search_things_idx', 'card_names_search_idx') and i.indisvalid)     as indexes_are_ready,
  has_function_privilege('anon', 'public.search_chats(text, text, text, text[], boolean, boolean, uuid)', 'execute')
    and has_function_privilege('authenticated', 'public.search_chats(text, text, text, text[], boolean, boolean, uuid)', 'execute') as everyone_can_search,
  not has_function_privilege('anon', 'public.chat_search_words(text, boolean, boolean)', 'execute')                         as inner_parts_are_not_for_visitors,
  not exists (select 1 from public.search_chats('the') s join public.chat_messages m on m.id = s.id where m.removed_at is not null) as nothing_removed,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'seed messages are for staff')
    or not exists (select 1 from public.search_chats('the') s where public.is_seed(s.author_id))                            as no_made_up_ones_for_visitors;
