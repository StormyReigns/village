-- The Staff room is for the village's own staff (Matt, 2026-12-24; docs/staff.md, "Who's staff"). Safe to run twice.
-- Run after 20261230300000_private_votes.sql, in the SQL Editor as usual. The site works before and after it.
--
-- Staff was "a moderator of any game", and starting a game makes you its moderator. Now it's a Village-wide moderator or the
-- Founder. A game's moderator loses the staff chat, the site feed, the site's numbers and other games' reports, and no longer
-- sees the made-up seed content. They keep everything in their own game: its reports are on its Workshop's Notice Board.
-- Rerunning 20261205000000_staff_room.sql undoes this: run this one again after it.

do $$
begin
  if to_regprocedure('public.runs_village(uuid)') is null or to_regprocedure('public.staff_reports()') is null then
    raise exception 'Run 20261230000000_moderator_limits.sql first.';
  end if;
end $$;

-- Everything staff-only asks this one function: the staff chat, staff_feed, staff_stats, staff_reports, staff_remove_message
-- and the seed content. Visitors may call it (reading a chat does), and get false.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.runs_village(auth.uid())
$$;
revoke execute on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- Readout (every column should say true) ---------------------------------------------------------------------------------------
select
  position('runs_village' in pg_get_functiondef('public.is_staff()'::regprocedure)) > 0                 as staff_is_village_wide,
  (select count(*) = 4 from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%public.is_staff()%'
     and proname in ('staff_feed', 'staff_stats', 'staff_reports', 'staff_remove_message'))             as the_room_asks_it,
  (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'staff_messages'
     and coalesce(qual, with_check) like '%is_staff()%')                                                as the_chat_asks_it,
  has_function_privilege('anon', 'public.is_staff()', 'execute')                                        as visitors_can_still_read,
  exists (select 1 from public.moderators where game_id is null)
    or exists (select 1 from public.profiles where is_founder)                                          as somebody_is_staff;
