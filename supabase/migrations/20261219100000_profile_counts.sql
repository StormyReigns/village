-- Village: a profile's numbers, counted in full (Build 2, 2026-12-19).
--
-- Profiles (/me and /u/name, src/components/profile/standing.tsx) counted from the newest 500 Drafts,
-- 2,000 votes and 2,000 chat messages they load for their lists, so past that the totals stopped
-- (Matt's showed 500 changes in the app; the real total was 563). profile_counts counts everything
-- in one trip, without sending any rows:
--
--   harvests   Drafts that reached the app (status 'stable'): the title, Keeper stars, "changes in the app"
--   drafts     every Draft ("Drafts in all")
--   votes      votes cast on Drafts
--   weeks      active weeks: weeks (Monday to Sunday, UTC, as activeWeeks in src/lib/ranks.ts) with a
--              Draft, a vote or a chat message, the same count inbox_title_check uses for titles
--   games      per game: { harvests, started } for the badges (started: Drafts not removed)
--
-- It runs as whoever reads it (security invoker), so it counts only what they could read anyway:
-- the same rows the profile's own queries see. Reads only. Safe to run twice.

create or replace function public.profile_counts(who uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'harvests', (select count(*) from public.drafts where author_id = who and status = 'stable'),
    'drafts',   (select count(*) from public.drafts where author_id = who),
    'votes',    (select count(*) from public.draft_votes where voter_id = who),
    'weeks',    (select count(distinct wk) from (
                   select date_trunc('week', created_at at time zone 'UTC') as wk from public.drafts where author_id = who
                   union select date_trunc('week', created_at at time zone 'UTC') from public.draft_votes where voter_id = who
                   union select date_trunc('week', created_at at time zone 'UTC') from public.chat_messages where author_id = who and removed_at is null
                 ) w),
    'games',    coalesce((select jsonb_object_agg(game_id, jsonb_build_object('harvests', harvests, 'started', started))
                 from (select game_id,
                              count(*) filter (where status = 'stable') as harvests,
                              count(*) filter (where status <> 'removed') as started
                       from public.drafts where author_id = who group by game_id) g), '{}'::jsonb)
  )
$$;

revoke all on function public.profile_counts(uuid) from public;
grant execute on function public.profile_counts(uuid) to anon, authenticated;

-- What to read: the function is there, and runs as the reader.
select
  exists (select 1 from pg_proc where proname = 'profile_counts' and pronamespace = 'public'::regnamespace) as profile_counts_added,
  not (select prosecdef from pg_proc where proname = 'profile_counts' and pronamespace = 'public'::regnamespace) as runs_as_the_reader;
