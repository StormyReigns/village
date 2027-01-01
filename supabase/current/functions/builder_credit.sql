-- Last changed by 20261231700000_faster_credit.sql
-- Before that: 20261219300000_builder_credit.sql, 20261231200000_answers_and_votes.sql
CREATE OR REPLACE FUNCTION public.builder_credit(g text DEFAULT NULL::text, who uuid DEFAULT NULL::uuid)
 RETURNS TABLE(game_id text, profile_id uuid, entries integer, fixes integer, confirmed integer, answers integer, week integer, moderator boolean, helpful integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with built as (
    select c.game_id, c.author_id as profile_id,
           count(*) filter (where c.added) as entries,
           count(*) filter (where c.live and not c.added) as fixes,
           count(*) filter (where c.live and c.decided_at > now() - interval '7 days') as week
    from public.credit_drafts(g, who) c
    group by 1, 2
  ),
  -- Yes votes from other people on your Drafts (your own vote on your own Draft never counts).
  yes as (
    select d.game_id, d.author_id as profile_id, count(*) as n
    from public.drafts d join public.draft_votes v on v.draft_id = d.id
    where v.value = 1 and v.voter_id <> d.author_id and d.status <> 'removed'
      and (g is null or d.game_id = g) and (who is null or d.author_id = who)
    group by 1, 2
  ),
  -- Your answers to someone else's question that became an entry or fix in the app.
  ans as (
    select q.game_id, q.answered_by as profile_id, count(*) as n
    from public.questions q join public.drafts d on d.id = q.answer_draft_id
    where d.status = 'stable' and q.status <> 'removed' and q.answered_by is not null
      and q.asked_by is distinct from q.answered_by
      and (g is null or q.game_id = g) and (who is null or q.answered_by = who)
    group by 1, 2
  ),
  -- Your replies in a Help post that helped (Build 39): someone else tapped "This helped", or someone else marked it the
  -- best answer. Each reply counts once, however many taps. Not on your own question; seed never counts, on either side.
  helped as (
    select m.game_id, m.author_id as profile_id, count(*) as n
    from public.chat_messages m
    join public.chat_messages p on m.thread_key = 'post:' || p.id and p.id <> m.id
    where m.scope = 'game' and m.kind = 'chat' and m.removed_at is null and p.removed_at is null
      and p.author_id <> m.author_id and not public.is_seed(m.author_id) and not public.is_seed(p.author_id)
      and (g is null or m.game_id = g) and (who is null or m.author_id = who)
      and (exists (select 1 from public.chat_votes v where v.message_id = m.id and v.value = 1 and v.profile_id <> m.author_id and not v.seed)
        or exists (select 1 from public.chat_answers a where a.message_id = m.id and a.marked_by is distinct from m.author_id))
    group by 1, 2
  ),
  everyone as (
    select b.game_id, b.profile_id from built b where b.entries + b.fixes > 0
    union select y.game_id, y.profile_id from yes y
    union select a.game_id, a.profile_id from ans a
    union select h.game_id, h.profile_id from helped h
  )
  select e.game_id, e.profile_id,
         coalesce(b.entries, 0)::int, coalesce(b.fixes, 0)::int, coalesce(y.n, 0)::int, coalesce(a.n, 0)::int, coalesce(b.week, 0)::int,
         exists (select 1 from public.moderators m where m.profile_id = e.profile_id and (m.game_id is null or m.game_id = e.game_id)),
         coalesce(h.n, 0)::int
  from everyone e
  left join built b on b.game_id = e.game_id and b.profile_id = e.profile_id
  left join yes y on y.game_id = e.game_id and y.profile_id = e.profile_id
  left join ans a on a.game_id = e.game_id and a.profile_id = e.profile_id
  left join helped h on h.game_id = e.game_id and h.profile_id = e.profile_id
$function$;
