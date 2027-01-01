-- Last changed by 20261230300000_private_votes.sql
-- Before that: 20261219100000_profile_counts.sql
CREATE OR REPLACE FUNCTION public.profile_counts(who uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;
