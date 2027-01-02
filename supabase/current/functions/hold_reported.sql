-- Last changed by 20270202000000_whose_report_hides.sql
-- Before that: 20270128000000_serious_reports.sql, 20270131000000_visitor_reports.sql
CREATE OR REPLACE FUNCTION public.hold_reported(f flags)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
