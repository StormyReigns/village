-- Last changed by 20270130000000_forum_list.sql
-- Before that: 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.my_chats(max_rows integer DEFAULT 50)
 RETURNS TABLE(scope text, game_id text, thread_key text, follow text, posted boolean, last_read_id bigint, unread integer, last_id bigint, last_at timestamp with time zone, fresh integer, tagged boolean, fresh_from bigint, looked boolean, home text, title text, page text, root jsonb, last jsonb, names jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;
