-- Most wanted lists a game only once two or more players asked for it (Matt, 2026-12-21; docs/home.md). A name one
-- player typed is never handed to everyone, so a rude or joke name needs company before it shows. Safe to run twice.
-- Run after 20261221000000_game_asks.sql, in the SQL Editor as usual. Nothing else needs to run with it.
--
-- Only wanted_games changes. Asking, taking back, the counts for one name (wanted_count, which never returns a name)
-- and the link to a started game stay as they are. The page already hides single asks, so it looks the same before
-- and after; this keeps the names themselves out of the answer.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.game_asks') is null then
    raise exception 'Run 20261221000000_game_asks.sql first: this changes its wanted_games.';
  end if;
end $$;

-- 1. Two asks or more -------------------------------------------------------------------------------------------------
create or replace function public.wanted_games(max_rows int default 5)
returns table (name text, name_key text, asks int)
language sql stable security definer set search_path = public as $$
  select mode() within group (order by a.name) as name, a.name_key, count(*)::int as asks
  from public.game_asks a
  where a.game_id is null
  group by a.name_key
  having count(*) >= 2
  order by count(*) desc, min(a.created_at)
  limit least(greatest(coalesce(max_rows, 5), 1), 50)
$$;
revoke execute on function public.wanted_games(int) from public;
grant execute on function public.wanted_games(int) to anon, authenticated;

-- 2. Readout ----------------------------------------------------------------------------------------------------------
-- Every line should say true.
select
  position('having count(*) >= 2' in pg_get_functiondef('public.wanted_games(integer)'::regprocedure)) > 0 as needs_two_asks,
  has_function_privilege('anon', 'public.wanted_games(integer)', 'execute') as front_page_reads_most_wanted,
  (select prosecdef from pg_proc where oid = 'public.wanted_games(integer)'::regprocedure) as counts_only_never_who;
