-- Last changed by 20270203000000_entry_chats.sql
CREATE OR REPLACE FUNCTION public.entry_chats(p_days integer DEFAULT 14, p_each integer DEFAULT 12)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with holds as (
    select m.id, m.game_id, m.thread_key, m.linked_draft_id from public.chat_messages m
    where m.scope = 'game' and m.topic_id is null and m.kind = 'chat' and m.removed_at is null and not m.spoiler
      and (m.poll is not null or m.attachments is not null)
      and not (m.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
    order by m.id desc limit 300
  ), about as (
    -- Said in an entry's chat, or about an update of it.
    select h.id, h.game_id, coalesce(substring(h.thread_key from '^card:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid, d.card_id) as card
    from holds h
    left join public.drafts d on d.game_id = h.game_id and d.status <> 'removed' and d.id = case when h.thread_key is null then h.linked_draft_id
      else substring(h.thread_key from '^draft:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid end
  ), held as (
    select distinct on (a.card) a.card, a.game_id, a.id from about a where a.card is not null order by a.card, a.id desc
  ), entries as (
    select h.card, h.game_id, h.id, v.content ->> 'name' as name, p.title as page
    from held h
    join public.cards c on c.id = h.card and c.game_id = h.game_id
    join public.card_pointers cp on cp.card_id = c.id and cp.channel = 'stable'
    join public.card_revisions v on v.id = cp.revision_id
    join public.game_blocks b on b.game_id = c.game_id and b.block_key = c.block_key
    join public.app_pages p on p.game_id = b.game_id and p.page_key = b.page_key
    where coalesce(v.content ->> 'spoiler', 'false') <> 'true' and coalesce(v.content ->> 'header', 'false') <> 'true'
      and coalesce(v.content ->> 'name', '') <> ''
  ), talk as (
    select e.*, s.replies, s.last_id, s.keys, row_number() over (partition by e.game_id order by s.last_id desc) as nth
    from entries e
    cross join lateral (
      -- One part for each way they're kept, so each is found by its index.
      select count(*) filter (where x.id <> e.id)::int as replies, max(x.id) as last_id,
             array_agg(distinct x.thread_key) filter (where x.thread_key is not null) as keys
      from (
        select m.* from public.chat_messages m where m.thread_key = 'card:' || e.card and m.id >= e.id
        union all
        select m.* from public.drafts d join public.chat_messages m on m.thread_key = 'draft:' || d.id and m.id >= e.id where d.card_id = e.card and d.status <> 'removed'
        union all
        select m.* from public.drafts d join public.chat_messages m on m.linked_draft_id = d.id and m.thread_key is null and m.id >= e.id where d.card_id = e.card and d.status <> 'removed'
      ) x
      where x.scope = 'game' and x.game_id = e.game_id and x.kind = 'chat' and x.removed_at is null
        and not (x.author_id between '5eed0000-0000-4000-8000-000000000000' and '5eed0000-0000-4000-8000-ffffffffffff')
    ) s
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'card', t.card, 'game_id', t.game_id, 'name', t.name, 'page', t.page, 'keys', coalesce(to_jsonb(t.keys), '[]'),
      'body', m.body, 'created_at', m.created_at,
      'author', jsonb_build_object('id', m.author_id, 'username', a.username, 'display_name', a.display_name, 'avatar_url', a.avatar_url),
      'replies', t.replies, 'last_at', l.created_at, 'last_by', case when t.replies > 0 then coalesce(nullif(b.display_name, ''), b.username) end)
    order by t.last_id desc), '[]')
  from talk t
  join public.chat_messages m on m.id = t.id
  join public.chat_messages l on l.id = t.last_id
  left join public.profiles a on a.id = m.author_id
  left join public.profiles b on b.id = l.author_id
  where t.nth <= least(greatest(coalesce(p_each, 12), 1), 24)
    and l.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 14), 1), 365))
$function$;
