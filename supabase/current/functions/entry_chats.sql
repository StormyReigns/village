-- Last changed by 20270203000000_entry_chats.sql
CREATE OR REPLACE FUNCTION public.entry_chats(p_days integer DEFAULT 14, p_each integer DEFAULT 12)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;
