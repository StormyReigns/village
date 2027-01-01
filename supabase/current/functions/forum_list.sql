-- Last changed by 20270130000000_forum_list.sql
CREATE OR REPLACE FUNCTION public.forum_list(p_scope text, p_game text DEFAULT NULL::text, p_days integer DEFAULT NULL::integer, p_player boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;
