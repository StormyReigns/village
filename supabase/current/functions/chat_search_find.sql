-- Last changed by 20270122000000_take_a_game_down.sql
-- Before that: 20261231800000_closest_matches.sql
CREATE OR REPLACE FUNCTION public.chat_search_find(q tsquery, p_here text, p_only text, p_open text[], p_answered boolean, p_things boolean, p_from uuid)
 RETURNS TABLE(id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text, body text, spoiler boolean, best boolean, answered boolean, created_at timestamp with time zone, author_id uuid, username text, display_name text, avatar_url text, picture text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      -- One that's been taken down isn't found at all.
      and (m.scope <> 'game' or exists (select 1 from public.games g where g.id = m.game_id and g.status <> 'archived'
           and (g.status <> 'draft' or m.game_id in (p_here, p_only))))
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
end $function$;
