-- Who can see and close a report (docs/staff.md, "Reports"). Safe to run twice.
-- Run after 20270120000000, in the SQL Editor as usual, any time before the site that goes with it: the site works before and after it.
-- Running it closes, opens and sends nothing.
--
-- The rule: a report is read and closed by chosen staff, who are the Admin, the ArchMods, and mods appointed for that game.
--   Someone who started a game and wasn't appointed still moderates it: hiding messages, 1-hour bans, Drafts. They see which things in
--   their game were reported, so they can act on them, through reported_here(). Who reported, why, and closing it are for chosen staff.
--   The person a report is about still sees nothing of it, whoever they are. Reporters still read their own.
--
-- What it changes:
-- 1. may_close_report(game): the rule, in one place. can_handle_report stays as it is, for messages, bans and mutes.
-- 2. flags: the two table rules (read, close) ask it.
-- 3. A report only stops being open when chosen staff close it, whatever else happens to the thing it's about. Until then it waits in the
--    Staff room and its notices stay unread.
-- 4. report_notify, handle_report, staff_reports, staff_feed and staff_log ask it too. A few words inside each are changed, as they are
--    in the database now.
-- 5. reported_here(game): what's reported there and still showing, for its moderators.
--
-- If an older file that makes one of those functions or rules is ever run again, run this one again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.sheet_is_mine(uuid)') is null or to_regprocedure('public.runs_village(uuid)') is null
     or to_regprocedure('public.staff_log(bigint, int, text, uuid)') is null or to_regclass('public.concerns') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'moderators' and column_name = 'appointed_at') then
    raise exception 'Run the migrations before this one first (up to 20270120000000).';
  end if;
end $$;

-- 1. The rule ---------------------------------------------------------------------------------------------------------
-- g null: a report outside any game, which is for ArchMods and the Admin.
create or replace function public.may_close_report(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.runs_village(auth.uid())
    or exists (select 1 from public.moderators m where m.profile_id = auth.uid() and m.game_id = g and m.appointed_at is not null))
$$;
revoke execute on function public.may_close_report(text) from public, anon;
grant execute on function public.may_close_report(text) to authenticated;

-- 2. The table ----------------------------------------------------------------------------------------------------------
alter policy "read flags" on public.flags using (
  reporter_id = (select auth.uid())
  or (public.may_close_report(game_id) and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
      and not public.sheet_is_mine(sheet_id)));
alter policy "mods handle flags" on public.flags using (
  public.may_close_report(game_id) and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
  and not public.sheet_is_mine(sheet_id))
with check (
  public.may_close_report(game_id) and handled_by = (select auth.uid()) and status in ('resolved', 'dismissed')
  and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)
  and not public.sheet_is_mine(sheet_id));

-- 3. Closing -------------------------------------------------------------------------------------------------------------
-- Publishing a Draft or taking a video down also closes the reports on it. That goes on for chosen staff; for anyone else the action
-- goes through and the report waits. No one signed in (the SQL Editor, timed jobs): as before.
create or replace function public.flags_closing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if public.may_close_report(old.game_id)
     and not public.flag_about_me(old.message_id, old.draft_id, old.question_id, old.video_id, old.tier_placement_id, old.community_id)
     and not public.sheet_is_mine(old.sheet_id) then
    return new;
  end if;
  return null;  -- this report stays as it was; whatever closed it carries on
end $$;
revoke execute on function public.flags_closing() from public, anon, authenticated;
create or replace trigger flags_closing before update of status on public.flags
  for each row when (old.status is distinct from new.status) execute function public.flags_closing();

-- 4. The functions ---------------------------------------------------------------------------------------------------------
do $patch$
declare
  c     record;
  def   text;
  times int;
begin
  for c in select * from (values
    -- Who gets the notice.
    (1, 'public.report_notify(public.flags)', 1, 'where m.game_id is null or m.game_id = f.game_id', 'where m.game_id is null or (m.game_id = f.game_id and m.appointed_at is not null)'),
    -- Closing one.
    (2, 'public.handle_report(bigint, boolean, text)', 1, 'public.can_handle_report(f.game_id)', 'public.may_close_report(f.game_id)'),
    -- The Staff room: who may act, and so who reads the reporter, their note and why it was closed.
    (3, 'public.staff_reports()', 1, 'public.can_handle_report(f.game_id)', 'public.may_close_report(f.game_id)'),
    (4, 'public.staff_feed(timestamptz, int)', 3, 'public.can_handle_report(f.game_id)', 'public.may_close_report(f.game_id)'),
    (5, 'public.staff_log(bigint, int, text, uuid)', 1, 'l.flag_id is null or public.can_handle_report(l.game_id)', 'l.flag_id is null or public.may_close_report(l.game_id)')
  ) as v (n, fn, places, was, now) order by n loop
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    -- Already changed (this ran before).
    continue when times = 0 and strpos(def, c.now) > 0;
    if times <> c.places then
      raise exception 'Change % to % didn''t find its lines (found %, not %). Nothing was changed.', c.n, c.fn, times, c.places;
    end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;

-- 5. For a game's moderators ------------------------------------------------------------------------------------------------
-- What's reported in a game and still showing, once each, and nothing about the report itself. Never the asker's own things. Empty for
-- anyone who doesn't moderate there.
create or replace function public.reported_here(g text)
returns table (message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id
  from public.flags f
  where f.game_id = g and f.status = 'open' and f.sheet_id is null and public.can_handle_report(g)
    and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
    and case
      when f.message_id is not null then exists (select 1 from public.chat_messages m where m.id = f.message_id and m.removed_at is null)
      when f.draft_id is not null then exists (select 1 from public.drafts d where d.id = f.draft_id and d.status in ('checking', 'open', 'approved', 'preview'))
      when f.question_id is not null then exists (select 1 from public.questions q where q.id = f.question_id and q.status <> 'removed')
      when f.video_id is not null then exists (select 1 from public.videos v where v.id = f.video_id and v.status = 'live')
      when f.tier_placement_id is not null then exists (select 1 from public.tier_placements t where t.id = f.tier_placement_id and t.reason is not null)
      else exists (select 1 from public.communities c where c.id = f.community_id and c.status = 'live') end
  limit 200
$$;
revoke execute on function public.reported_here(text) from public, anon;
grant execute on function public.reported_here(text) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  (select count(*) = 2 and bool_and(qual like '%may_close_report%' and qual like '%flag_about_me%' and qual like '%sheet_is_mine%' and qual not like '%can_handle_report%')
     from pg_policies where schemaname = 'public' and tablename = 'flags' and policyname in ('read flags', 'mods handle flags'))   as the_table_asks_it,
  exists (select 1 from pg_trigger where tgrelid = 'public.flags'::regclass and tgname = 'flags_closing' and tgenabled = 'O')      as only_chosen_staff_close,
  (select bool_and(pg_get_functiondef(f::regprocedure) like '%may_close_report%')
     from unnest(array['public.handle_report(bigint, boolean, text)', 'public.staff_reports()', 'public.staff_feed(timestamptz, int)',
       'public.staff_log(bigint, int, text, uuid)']) f)
    and pg_get_functiondef('public.report_notify(public.flags)'::regprocedure) like '%m.appointed_at is not null%'                 as the_functions_ask_it,
  (select bool_and(has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'))
     from unnest(array['public.may_close_report(text)', 'public.reported_here(text)', 'public.handle_report(bigint, boolean, text)',
       'public.staff_reports()', 'public.staff_feed(timestamptz, int)', 'public.staff_log(bigint, int, text, uuid)']) f)            as signed_in_only,
  not has_function_privilege('authenticated', 'public.flags_closing()', 'execute')
    and not has_function_privilege('authenticated', 'public.report_notify(public.flags)', 'execute')                               as inner_parts_are_private;
