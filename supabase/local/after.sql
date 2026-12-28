-- Run after the migrations, on the database on this PC only (scripts/local-db.mjs, docs/local-database.md). Never in Supabase's
-- SQL Editor: it would switch off the live site's timers.

-- Timers are off here: nothing posts to Discord, and nothing changes by itself while a test looks at it. To try one, call its
-- function by hand, such as: select public.post_forum_lines();
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job;
  end if;
end $$;

-- An old version of this function that the live database no longer has.
drop function if exists public.share_tier_list(text, text, boolean);
