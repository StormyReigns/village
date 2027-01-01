-- Last changed by 20261231200000_answers_and_votes.sql
-- Before that: 20261226000000_seed_content.sql
CREATE OR REPLACE FUNCTION public.seed_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with m as (select x.id, public.is_seed(x.author_id) or (x.event ->> 'seed') is not distinct from 'true' as seed from public.chat_messages x)
  select jsonb_object_agg(t.name, jsonb_build_object('seed', t.seed, 'real', t.total - t.seed)) from (
    select 'accounts' as name, count(*) filter (where public.is_seed(id)) as seed, count(*) as total from public.profiles
    union all select 'messages', count(*) filter (where seed), count(*) from m
    union all select 'reactions', count(*) filter (where public.is_seed(r.profile_id) or m.seed), count(*)
      from public.chat_reactions r join m on m.id = r.message_id
    union all select 'helped and agree votes', count(*) filter (where v.seed or m.seed), count(*)
      from public.chat_votes v join m on m.id = v.message_id
    union all select 'best answers', count(*) filter (where m.seed), count(*)
      from public.chat_answers a join m on m.id = a.post_id
    union all select 'mentions', count(*) filter (where public.is_seed(n.profile_id) or m.seed), count(*)
      from public.chat_mentions n join m on m.id = n.message_id
    union all select 'follows and read marks', count(*) filter (where public.is_seed(k.profile_id) or s.ref is not null), count(*)
      from public.chat_thread_marks k left join public.seed_rows s
        on s.kind = 'mark' and s.ref = concat_ws('|', k.profile_id, k.scope, coalesce(k.game_id, ''), k.thread_key)
    union all select 'system lines', count(*) filter (where public.is_seed(l.author_id) or s.ref is not null), count(*)
      from public.forum_lines l left join public.seed_rows s on s.kind = 'line' and s.ref = l.id::text
    -- Never seeded; here to show they don't move.
    union all select 'drafts', count(*) filter (where public.is_seed(author_id)), count(*) from public.drafts
    union all select 'votes', count(*) filter (where public.is_seed(voter_id)), count(*) from public.draft_votes
    union all select 'badges', count(*) filter (where public.is_seed(profile_id)), count(*) from public.badge_awards
    -- News of a tag, in a database where 20261124000000_inbox_news.sql has been run.
    union all select 'inbox', count(*) filter (where public.is_seed(profile_id) or payload ->> 'message' in (select id::text from m where seed)), count(*) from public.inbox
  ) t
$function$;
