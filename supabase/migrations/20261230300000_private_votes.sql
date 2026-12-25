-- Votes are private (review 2026-12-24, finding 1.5; docs/staff.md). Safe to run twice.
-- PUSH THE SITE FIRST, then run this, after 20261230200000_account_checks.sql. (An older site would show 0 or 1 of the 5 votes
-- a new game needs, though the votes themselves would still count.)
--
-- Anyone, signed in or not, could read who voted which way on every Draft, batch and new game. Now you can read your own
-- votes; everyone gets the totals, from small functions that return only counts (as draft_viewer_counts() already does).
-- Community and video votes already worked this way.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.only_discord_signups(jsonb)') is null then
    raise exception 'Run 20261230200000_account_checks.sql and everything before it first.';
  end if;
end $$;

-- 1. The counts --------------------------------------------------------------------------------------------------------------
create or replace function public.draft_vote_counts() returns table (draft_id uuid, ups bigint, downs bigint)
language sql stable security definer set search_path = public as $$
  select v.draft_id, count(*) filter (where v.value = 1), count(*) filter (where v.value = -1) from public.draft_votes v group by v.draft_id
$$;
create or replace function public.batch_vote_counts() returns table (batch_id uuid, ups bigint, downs bigint)
language sql stable security definer set search_path = public as $$
  select v.batch_id, count(*) filter (where v.value = 1), count(*) filter (where v.value = -1) from public.batch_votes v group by v.batch_id
$$;
create or replace function public.game_vote_count(g text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.game_votes v where v.game_id = g
$$;
-- For profile_counts: how many votes someone has cast, and the weeks they voted in. Never on what, or which way.
create or replace function public.vote_weeks(who uuid) returns table (week timestamp, votes bigint)
language sql stable security definer set search_path = public as $$
  select date_trunc('week', v.created_at at time zone 'UTC'), count(*) from public.draft_votes v where v.voter_id = who group by 1
$$;
revoke all on function public.draft_vote_counts() from public;
revoke all on function public.batch_vote_counts() from public;
revoke all on function public.game_vote_count(text) from public;
revoke all on function public.vote_weeks(uuid) from public;
grant execute on function public.draft_vote_counts() to anon, authenticated;
grant execute on function public.batch_vote_counts() to anon, authenticated;
grant execute on function public.game_vote_count(text) to anon, authenticated;
grant execute on function public.vote_weeks(uuid) to anon, authenticated;

-- 2. The same views, from the counts -------------------------------------------------------------------------------------------
create or replace view public.draft_scores with (security_invoker = true) as
select d.id as draft_id,
       d.game_id,
       d.block_key,
       coalesce(v.ups, 0)   as ups,
       coalesce(v.downs, 0) as downs,
       coalesce(w.viewers, 0) as viewers,
       public.wilson_lower(
         greatest(coalesce(v.ups, 0) - coalesce(v.downs, 0), 0),
         greatest(coalesce(w.viewers, 0), coalesce(v.ups, 0) + coalesce(v.downs, 0))
       ) as standout
from public.drafts d
left join public.draft_vote_counts() v on v.draft_id = d.id
left join public.draft_viewer_counts() w on w.draft_id = d.id
where d.status <> 'removed';

create or replace view public.batch_scores with (security_invoker = true) as
select b.id as batch_id,
       b.game_id,
       coalesce(v.ups, 0)   as ups,
       coalesce(v.downs, 0) as downs,
       public.wilson_lower(
         greatest(coalesce(v.ups, 0) - coalesce(v.downs, 0), 0),
         coalesce(v.ups, 0) + coalesce(v.downs, 0)
       ) as standout
from public.draft_batches b
left join public.batch_vote_counts() v on v.batch_id = b.id
where b.status <> 'removed';

-- As in 20261219100000_profile_counts.sql, with votes read through vote_weeks().
create or replace function public.profile_counts(who uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'harvests', (select count(*) from public.drafts where author_id = who and status = 'stable'),
    'drafts',   (select count(*) from public.drafts where author_id = who),
    'votes',    (select coalesce(sum(w.votes), 0)::bigint from public.vote_weeks(who) w),
    'weeks',    (select count(distinct wk) from (
                   select date_trunc('week', created_at at time zone 'UTC') as wk from public.drafts where author_id = who
                   union select w.week from public.vote_weeks(who) w
                   union select date_trunc('week', created_at at time zone 'UTC') from public.chat_messages where author_id = who and removed_at is null
                 ) w),
    'games',    coalesce((select jsonb_object_agg(game_id, jsonb_build_object('harvests', harvests, 'started', started))
                 from (select game_id,
                              count(*) filter (where status = 'stable') as harvests,
                              count(*) filter (where status <> 'removed') as started
                       from public.drafts where author_id = who group by game_id) g), '{}'::jsonb)
  )
$$;

-- 3. Your own votes only -------------------------------------------------------------------------------------------------------
drop policy if exists "read votes" on public.draft_votes;
drop policy if exists "read own votes" on public.draft_votes;
create policy "read own votes" on public.draft_votes for select to authenticated using (voter_id = (select auth.uid()));
drop policy if exists "read batch votes" on public.batch_votes;
drop policy if exists "read own batch votes" on public.batch_votes;
create policy "read own batch votes" on public.batch_votes for select to authenticated using (voter_id = (select auth.uid()));
drop policy if exists "read game votes" on public.game_votes;
drop policy if exists "read own game votes" on public.game_votes;
create policy "read own game votes" on public.game_votes for select to authenticated using (voter_id = (select auth.uid()));

-- 4. Readout (every column should say true) ----------------------------------------------------------------------------------
select
  (select count(*) = 3 and bool_and(qual like '%voter_id%') from pg_policies where schemaname = 'public' and cmd = 'SELECT'
     and tablename in ('draft_votes', 'batch_votes', 'game_votes'))                                     as only_your_own_votes,
  has_function_privilege('anon', 'public.draft_vote_counts()', 'execute')
    and has_function_privilege('anon', 'public.game_vote_count(text)', 'execute')                       as everyone_gets_totals,
  (select coalesce(sum(ups + downs), 0) from public.draft_scores)
    = (select count(*) from public.draft_votes v join public.drafts d on d.id = v.draft_id where d.status <> 'removed') as totals_add_up,
  (select bool_and(coalesce(array_to_string(reloptions, ','), '') like '%security_invoker=true%') from pg_class
   where oid in ('public.draft_scores'::regclass, 'public.batch_scores'::regclass))                     as views_follow_the_rules;
