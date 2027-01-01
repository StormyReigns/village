-- Who can set a message aside with a report (docs/staff.md, "Serious reports"). Safe to run twice.
-- Run after 20270201000000, in the SQL Editor as usual, before or after the site that goes with it: only a few words on the site change.
-- Running it hides, brings back, sends and deletes nothing. A message that waits now goes on waiting until staff decide.
--
-- The rule: a report for a child's safety or private information sets the message aside when the villager who sent it
--   - has votes that count (counts_as_voter: a change of theirs that staff let in, a chosen moderator, an ArchMod, the Admin), or
--   - is trusted, everywhere or in the game the message is in (level_marks).
-- From anyone else the report is exactly as urgent: staff are told at once and it stands first. The message stays until they've read it.
-- The reports somebody sent without setting anything aside don't use up their 5 a day.
--
-- What it changes: one function, hold_reported, by one line. Everything it asked before, it still asks.
--
-- To undo it: run this file's function again without the line under "Who we know".
-- If 20270128000000 or 20270131000000 is ever run again, run this one again after it.

begin;

do $$
begin
  if to_regprocedure('public.counts_as_voter(uuid)') is null or to_regprocedure('public.level_of(uuid, text)') is null
     or to_regprocedure('public.holding_reason(text)') is null or to_regclass('public.visitor_reports') is null then
    raise exception 'Run 20270127000000, 20270128000000 and 20270131000000 before this one.';
  end if;
end $$;

create or replace function public.hold_reported(f public.flags) returns void
language plpgsql security definer set search_path = public as $$
declare m public.chat_messages%rowtype;
begin
  if f.message_id is null or f.reporter_id is null or not public.holding_reason(f.reason) then return; end if;
  select * into m from public.chat_messages where id = f.message_id for update;
  if m.id is null or m.held_at is not null or m.kind <> 'chat' or m.author_id = f.reporter_id or public.runs_village(m.author_id) then return; end if;
  -- Who we know: someone whose votes count, or who is trusted here. Anyone else's report is just as urgent, and the message stays until it's read.
  if not (public.counts_as_voter(f.reporter_id) or coalesce(public.level_of(f.reporter_id, m.game_id) = 'trusted', false)) then return; end if;
  -- Someone who moderates this game, or started it: the report is just as urgent, and the message stays until it's read.
  if exists (select 1 from public.moderators o where o.profile_id = m.author_id and o.game_id = m.game_id) then return; end if;
  -- The same when whoever reports it is muted or banned right now, in any game or everywhere.
  if exists (select 1 from public.mutes u where u.profile_id = f.reporter_id and u.lifted_at is null and (u.until is null or u.until > now())) then return; end if;
  -- Staff decided about these words before: that stands until they read this one. Words changed since are new ones.
  if exists (select 1 from public.flags x where x.message_id = m.id and x.id <> f.id and x.status <> 'open' and public.holding_reason(x.reason)
    and (m.edited_at is null or x.handled_at > m.edited_at)) then return; end if;
  if not public.count_write('report_hold', f.reporter_id, 5, interval '1 day') then return; end if;
  update public.chat_messages set held_at = now(), removed_at = coalesce(removed_at, now()) where id = m.id;
  if m.removed_at is null then
    perform public.hold_news(m.id, 'One of your messages is being looked at', 'It''s out of sight until the Village Staff have read it. Nothing is deleted, and you''ll hear what they decide.');
  end if;
end $$;
-- The reports table's own trigger (flags_hold) is the only one that calls it, and keeps a report whatever happens here.
revoke execute on function public.hold_reported(public.flags) from public, anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  pg_get_functiondef('public.hold_reported(public.flags)'::regprocedure) like '%counts_as_voter(f.reporter_id)%'
    and pg_get_functiondef('public.hold_reported(public.flags)'::regprocedure) like '%level_of(f.reporter_id, m.game_id)%'        as it_asks_who_reports,
  pg_get_functiondef('public.hold_reported(public.flags)'::regprocedure) like '%f.reporter_id is null%'                          as a_visitors_never_does,
  exists (select 1 from pg_trigger where tgrelid = 'public.flags'::regclass and tgname = 'flags_hold' and tgenabled = 'O')       as reports_still_ask_it,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r
    where has_function_privilege(r, 'public.hold_reported(public.flags)', 'execute'))                                            as nobody_calls_it_directly;
