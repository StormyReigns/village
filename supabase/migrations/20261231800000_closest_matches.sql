-- Search shows the closest matches when no message has every word (Run A of the chat check, 2026-12-25; docs/forums.md,
-- "Search"). Safe to run twice. Run any time after 20261231500000_search.sql, in the SQL Editor as usual. It adds and replaces
-- functions only: no table, rule, index or message changes. The site works before and after it: until it's run, a search with
-- no full match says "Nothing found", as today.
-- If 20261231500000_search.sql or 20261220100000_limits.sql is ever run again, run this again after it.
--
--   chat_search_terms    what's typed, one question a word. With p_key, small words ("through", "about") are left out.
--   chat_search_find     the search itself, moved here word for word from search_chats, so who may find what is written once.
--                        Nobody calls it from outside.
--   search_chats         as before: messages with every word.
--   search_chats_close   for when that finds nothing: messages with as many of the words as any has, down to half of them.

do $$
begin
  if to_regprocedure('public.search_chats(text, text, text, text[], boolean, boolean, uuid)') is null then
    raise exception 'Run 20261231500000_search.sql first.';
  end if;
end $$;

-- 1. The words --------------------------------------------------------------------------------------------------------
create or replace function public.chat_search_terms(p_words text, p_key boolean) returns tsquery[]
language plpgsql immutable set search_path = public as $$
declare
  typed text := btrim(public.chat_search_plain(left(p_words, 200)));
  terms tsquery[] := '{}';
  one   tsquery;
  w     text;
begin
  if char_length(coalesce(typed, '')) < 2 then return terms; end if;
  for w in select left(x, 40) from unnest((regexp_split_to_array(typed, '\s+'))[1:8]) x where x <> '' loop
    continue when p_key and numnode(plainto_tsquery('pg_catalog.english', w)) = 0;
    one := to_tsquery('pg_catalog.simple', '''' || replace(w, '\', '') || ''':*') || plainto_tsquery('pg_catalog.english', w);
    if numnode(one) > 0 and not one = any(terms) then terms := terms || one; end if;
  end loop;
  return terms;
end $$;

-- 2. The search -------------------------------------------------------------------------------------------------------
-- Runs as its owner, so the rules on who may find what are written out in it (20261231500000_search.sql says why).
create or replace function public.chat_search_find(q tsquery, p_here text, p_only text, p_open text[], p_answered boolean, p_things boolean, p_from uuid)
returns table (id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text,
  body text, spoiler boolean, best boolean, answered boolean, created_at timestamptz,
  author_id uuid, username text, display_name text, avatar_url text, picture text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  named   text[];
  opened  text[] := coalesce(p_open, '{}');
  seed_ok boolean := public.is_staff() or not exists (
    select 1 from pg_policies x where x.schemaname = 'public' and x.tablename = 'chat_messages' and x.policyname = 'seed messages are for staff');
begin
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

create or replace function public.search_chats(p_words text, p_here text default null, p_only text default null,
  p_open text[] default '{}', p_answered boolean default false, p_things boolean default false, p_from uuid default null)
returns table (id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text,
  body text, spoiler boolean, best boolean, answered boolean, created_at timestamptz,
  author_id uuid, username text, display_name text, avatar_url text, picture text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  every_word tsquery;
  term       tsquery;
begin
  foreach term in array public.chat_search_terms(p_words, false) loop
    every_word := case when every_word is null then term else every_word && term end;
  end loop;
  return query select * from public.chat_search_find(every_word, p_here, p_only, p_open, p_answered, p_things, p_from);
end $$;

create or replace function public.search_chats_close(p_words text, p_here text default null, p_only text default null,
  p_open text[] default '{}', p_answered boolean default false, p_things boolean default false, p_from uuid default null)
returns table (id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text,
  body text, spoiler boolean, best boolean, answered boolean, created_at timestamptz,
  author_id uuid, username text, display_name text, avatar_url text, picture text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  terms tsquery[] := public.chat_search_terms(p_words, true);
  total int := cardinality(terms);
  tier tsquery[] := array_fill(null::tsquery, array[8]);  -- tier[k]: at least k of the words so far
  more  tsquery;
begin
  -- One word that isn't there has nothing closer.
  if total = 0 or (total = 1 and cardinality(public.chat_search_terms(p_words, false)) = 1) then return; end if;
  for i in 1..total loop
    for k in reverse i..2 loop
      more := tier[k - 1] && terms[i];
      tier[k] := case when tier[k] is null then more else tier[k] || more end;
    end loop;
    tier[1] := case when i = 1 then terms[1] else tier[1] || terms[i] end;
  end loop;
  for k in reverse total..(total + 1) / 2 loop
    return query select * from public.chat_search_find(tier[k], p_here, p_only, p_open, p_answered, p_things, p_from);
    if found then return; end if;
  end loop;
end $$;

-- 3. Who may call them ------------------------------------------------------------------------------------------------
revoke execute on function public.chat_search_terms(text, boolean),
  public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid) from public, anon, authenticated;
revoke execute on function public.search_chats(text, text, text, text[], boolean, boolean, uuid),
  public.search_chats_close(text, text, text, text[], boolean, boolean, uuid) from public;
-- Visitors search too: the chats are open to read.
grant execute on function public.search_chats(text, text, text, text[], boolean, boolean, uuid),
  public.search_chats_close(text, text, text, text[], boolean, boolean, uuid) to anon, authenticated;

-- 4. Readout (every column should say true) ---------------------------------------------------------------------------
select
  has_function_privilege('anon', 'public.search_chats(text, text, text, text[], boolean, boolean, uuid)', 'execute')
    and has_function_privilege('authenticated', 'public.search_chats(text, text, text, text[], boolean, boolean, uuid)', 'execute')
    and has_function_privilege('anon', 'public.search_chats_close(text, text, text, text[], boolean, boolean, uuid)', 'execute')
    and has_function_privilege('authenticated', 'public.search_chats_close(text, text, text, text[], boolean, boolean, uuid)', 'execute') as everyone_can_search,
  not has_function_privilege('anon', 'public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.chat_search_find(tsquery, text, text, text[], boolean, boolean, uuid)', 'execute') as the_inner_search_is_closed,
  not exists (select 1 from public.search_chats_close('boss zyzzyva') s join public.chat_messages m on m.id = s.id where m.removed_at is not null) as nothing_removed,
  not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'seed messages are for staff')
    or not exists (select 1 from public.search_chats_close('boss zyzzyva') s where public.is_seed(s.author_id))            as no_made_up_ones_for_visitors;
