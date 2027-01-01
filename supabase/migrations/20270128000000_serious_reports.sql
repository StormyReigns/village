-- Serious reports, and reports about a person (docs/staff.md, "Reports" and "Names"). Safe to run twice.
-- Run after 20270125000000 (20270126 and 20270127 change nothing here, before or after), in the SQL Editor as usual, BEFORE the site that goes with it: today's site works before and after it.
-- Running it reports, hides, renames and sends nothing.
--
-- The rules:
--   Four reasons are serious: a threat or harassment, someone may hurt themselves, a child's safety, private information. Those reports
--     are for the ArchMods and the Admin. They're told, and they read and close them; a game's moderators aren't and don't.
--   A message reported for a child's safety or private information waits out of sight until they decide. Nothing is deleted. Closing the
--     report brings it back; "Hide message" keeps it hidden. Its author hears that it's being looked at, and then what was decided.
--   A villager can be reported, for their name, username or picture. That also goes to the ArchMods and the Admin.
--   The ArchMods and the Admin can reset a villager's name or username. They write why, the villager reads it, and can pick another after 7 days.
--
-- What it adds:
-- 1. chat_messages.held_at: when a message began to wait. While it waits, removed_at holds the same time, so everything that leaves out a
--    hidden message leaves this one out too. flags.profile_id, and flags.profile_named: what they were called when reported.
--    mod_log.serious: whether a log line is about a serious report, written with the line.
-- 2. serious_reason(reason), and one rule for who a report is for: may_know_flag and may_close_flag. The table, the notices, the Staff room,
--    the feed, the counts and the log all ask them.
-- 3. hold_reported: 5 messages a day for each reporter; after that a report is just as urgent, but the message stays until it's read. So it does
--    when the reporter is muted or banned, when staff decided about those words before, and when its author is an ArchMod, the Admin, or
--    a moderator or the starter of the game it's in.
-- 4. reset_name(who, 'name' | 'username' | 'both', why): 60 a day. A name becomes the next free "Villager 2", by the rules every name keeps.
--
-- If 20261227000000, 20261230000000, 20261231400000, 20270101000000, 20270105000000, 20270112000000, 20270121000000 or 20270124000000 is ever run again,
-- run this one again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.may_close_report(text)') is null or to_regprocedure('public.first_name_free(text, uuid)') is null
     or to_regprocedure('public.sheet_is_mine(uuid)') is null or to_regproc('public.send_rights_form') is null then
    raise exception 'Run the migrations before this one first (up to 20270125000000).';
  end if;
end $$;

-- 1. The columns --------------------------------------------------------------------------------------------------------
alter table public.chat_messages add column if not exists held_at timestamptz;
alter table public.flags add column if not exists profile_id uuid references public.profiles (id) on delete cascade;
alter table public.flags add column if not exists profile_named text;  -- written by the database, never by whoever reports
create index if not exists flags_profile_id_fk_idx on public.flags (profile_id);
alter table public.mod_log add column if not exists serious boolean not null default false;
-- One open report each about the same person. Once it's closed they can report them again: a name can change.
create unique index if not exists flags_reporter_profile_key on public.flags (reporter_id, profile_id) where status = 'open';
alter table public.flags drop constraint if exists flags_one_target;
alter table public.flags add constraint flags_one_target
  check (num_nonnulls(message_id, draft_id, question_id, video_id, tier_placement_id, community_id, sheet_id, profile_id) = 1);
alter table public.flags drop constraint if exists flags_reason_check;
alter table public.flags add constraint flags_reason_check
  check (reason in ('spam', 'rude', 'spoiler', 'wrong', 'other', 'threat', 'self_harm', 'child', 'private'));

-- 2. Who a report is for ------------------------------------------------------------------------------------------------
create or replace function public.serious_reason(why text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(why in ('threat', 'self_harm', 'child', 'private'), false) $$;
create or replace function public.holding_reason(why text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(why in ('child', 'private'), false) $$;
revoke execute on function public.serious_reason(text), public.holding_reason(text) from public, anon, authenticated;

-- Who made the thing, or is the person.
create or replace function public.flag_about(f public.flags) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(f.profile_id, (select s.profile_id from public.player_sheets s where s.id = f.sheet_id),
    public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id))
$$;
revoke execute on function public.flag_about(public.flags) from public, anon, authenticated;

-- Whether the asker may hear that it exists: never the person it's about, and a serious one only whoever runs the village.
create or replace function public.may_know_flag(f public.flags) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.flag_about(f) is distinct from auth.uid()
    and (not public.serious_reason(f.reason) or public.runs_village(auth.uid()))
$$;
-- Whether the asker reads who sent it and why, and closes it.
create or replace function public.may_close_flag(f public.flags) returns boolean
language sql stable security definer set search_path = public as $$
  select public.may_close_report(f.game_id) and public.may_know_flag(f)
$$;
revoke execute on function public.may_know_flag(public.flags), public.may_close_flag(public.flags) from public, anon, authenticated;
grant execute on function public.may_close_flag(public.flags) to authenticated;  -- the table's own rules ask it

-- A log line says for itself whether it's about a serious report, whoever writes it.
create or replace function public.mod_log_serious() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.serious := exists (select 1 from public.flags f where f.id = new.flag_id and public.serious_reason(f.reason));
  return new;
end $$;
revoke execute on function public.mod_log_serious() from public, anon, authenticated;
create or replace trigger mod_log_serious before insert on public.mod_log for each row execute function public.mod_log_serious();

alter policy "read flags" on public.flags using (reporter_id = (select auth.uid()) or public.may_close_flag(flags));
alter policy "mods handle flags" on public.flags using (public.may_close_flag(flags))
  with check (public.may_close_flag(flags) and handled_by = (select auth.uid()) and status in ('resolved', 'dismissed'));

-- 3. Messages that wait --------------------------------------------------------------------------------------------------
-- ArchMods and the Admin read one. Asked with what signed-out readers may already run, so nothing new is granted to them.
alter policy "read chat" on public.chat_messages
  using ((held_at is null and (removed_at is null or public.is_moderator(game_id))) or (held_at is not null and (select public.is_village_moderator() or exists (select 1 from public.profiles me where me.id = auth.uid() and me.is_founder))));

-- The words before an edit follow their message: while it waits, only an ArchMod or the Admin reads them.
alter policy "moderators read earlier words" on public.chat_message_edits
  using (exists (select 1 from public.chat_messages m where m.id = chat_message_edits.message_id
    and ((m.held_at is null and public.is_moderator(m.game_id)) or (select public.is_village_moderator() or exists (select 1 from public.profiles me where me.id = auth.uid() and me.is_founder)))));

-- Only the functions below write held_at. Nobody arrives with one.
create or replace function public.chat_hold_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.held_at := null;
  return new;
end $$;
revoke execute on function public.chat_hold_guard() from public, anon, authenticated;
create or replace trigger chat_hold_guard before insert on public.chat_messages
  for each row when (new.held_at is not null) execute function public.chat_hold_guard();

-- As before, plus the first two: a hold or its end is written as it is, and nothing else touches a message that waits.
create or replace function public.chat_guard_removal() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- the SQL Editor
  if new.held_at is distinct from old.held_at then return new; end if;
  if old.held_at is not null then
    if new.removed_at is null then
      raise exception 'This message is being looked at. Close its report in the Staff room, and it comes back.' using errcode = 'P0001';
    end if;
    -- An ArchMod or the Admin who removes it in its chat has decided: it stays hidden, in their name.
    if new.removed_by = me and old.removed_at = old.held_at and public.runs_village(me) then
      new.held_at := null; new.removed_at := now();
      perform public.hold_news(old.id, 'Your message stays hidden', 'The Village Staff read it and decided not to bring it back.');
      return new;
    end if;
    new.removed_at := old.removed_at; new.removed_by := old.removed_by;
    return new;
  end if;
  if old.removed_at is null then
    if new.removed_at is null then new.removed_by := null;
    else new.removed_at := now(); new.removed_by := me; end if;
  elsif new.removed_at is not null then
    new.removed_at := old.removed_at; new.removed_by := old.removed_by;  -- already hidden: the first one stands
  else
    new.removed_by := null;
    if old.removed_by is distinct from me then
      if old.removed_by = old.author_id then
        raise exception 'Its author took this message away, so it stays away.' using errcode = 'P0001';
      elsif not public.runs_village(me) and (old.author_id = me or public.runs_village(old.removed_by)) then
        raise exception 'A Village moderator has to bring this one back.' using errcode = 'P0001';
      end if;
    end if;
  end if;
  return new;
end $$;

-- A pinned post keeps its pin while it waits, and loses it if it's hidden for good.
create or replace trigger unpin_hidden_post after update of removed_at on public.chat_messages
  for each row when (new.removed_at is not null and new.held_at is null and new.topic_id is not null
    and (old.removed_at is null or old.held_at is not null))
  execute function public.unpin_hidden_post();

create or replace function public.hold_news(mid bigint, t text, b text) returns void
language sql security definer set search_path = public as $$
  delete from public.inbox i using public.chat_messages m
  where m.id = mid and i.profile_id = m.author_id and i.type = 'message_held' and i.payload ->> 'message' = mid::text;
  insert into public.inbox (profile_id, game_id, type, payload)
  select m.author_id, m.game_id, 'message_held', jsonb_build_object('message', m.id, 'back', m.removed_at is null, 'title', t, 'body', b)
  from public.chat_messages m where m.id = mid;
$$;
revoke execute on function public.hold_news(bigint, text, text) from public, anon, authenticated;

create or replace function public.hold_reported(f public.flags) returns void
language plpgsql security definer set search_path = public as $$
declare m public.chat_messages%rowtype;
begin
  if f.message_id is null or not public.holding_reason(f.reason) then return; end if;
  select * into m from public.chat_messages where id = f.message_id for update;
  if m.id is null or m.held_at is not null or m.kind <> 'chat' or m.author_id = f.reporter_id or public.runs_village(m.author_id) then return; end if;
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
revoke execute on function public.hold_reported(public.flags) from public, anon, authenticated;

-- The last report it waited for is closed, and nobody hid it: it's as it was before. If that report is gone instead (its sender left),
-- it stays hidden like any other, and staff can bring it back in its chat.
create or replace function public.flags_hold() returns trigger
language plpgsql security definer set search_path = public as $$
declare m public.chat_messages%rowtype; f public.flags;
begin
  f := case when tg_op = 'DELETE' then old else new end;
  begin
    if tg_op = 'INSERT' then
      perform public.hold_reported(f);
      return null;
    end if;
    select * into m from public.chat_messages where id = f.message_id for update;
    if m.held_at is null or exists (select 1 from public.flags x where x.message_id = m.id and x.status = 'open' and public.holding_reason(x.reason)) then return null; end if;
    if tg_op = 'UPDATE' and m.removed_at = m.held_at then
      update public.chat_messages set held_at = null, removed_at = null, removed_by = null where id = m.id;
      perform public.hold_news(m.id, 'Your message is back', 'The Village Staff read it, and it''s where you posted it.');
    else
      update public.chat_messages set held_at = null, removed_at = removed_at where id = m.id;
    end if;
  exception when others then
    -- Never lose a report, or block closing one, over its message.
    raise warning 'Message of report % not held or brought back: %', f.id, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.flags_hold() from public, anon, authenticated;
create or replace trigger flags_hold after insert or delete on public.flags for each row execute function public.flags_hold();
create or replace trigger flags_hold_closed after update of status on public.flags
  for each row when (old.status = 'open' and new.status <> 'open' and new.message_id is not null) execute function public.flags_hold();

-- 4. Reports: coming in, and closing ---------------------------------------------------------------------------------------
-- As before, plus a person.
create or replace function public.flag_game() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.profile_named := null;
  if new.profile_id is not null then
    if new.profile_id = new.reporter_id then raise exception 'That''s you. You can change your name on your profile.' using errcode = 'P0001'; end if;
    select concat_ws(' · ', nullif(p.display_name, ''), p.username) into new.profile_named from public.profiles p where p.id = new.profile_id;
  end if;
  if new.sheet_id is not null and not exists (select 1 from public.player_sheets s where s.id = new.sheet_id and s.shared and s.hidden_at is null) then
    raise exception 'That sheet isn''t shared any more.' using errcode = 'P0001';
  end if;
  new.game_id := coalesce(
    (select s.game_id from public.player_sheets s where s.id = new.sheet_id),
    (select game_id from public.chat_messages where id = new.message_id),
    (select game_id from public.drafts where id = new.draft_id),
    (select game_id from public.questions where id = new.question_id),
    (select game_id from public.videos where id = new.video_id),
    (select l.game_id from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.id = new.tier_placement_id),
    (select game_id from public.communities where id = new.community_id));
  return new;
end $$;

create or replace function public.report_notify(f public.flags) returns void
language sql security definer set search_path = public as $$
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, f.game_id, 'report_new', jsonb_strip_nulls(jsonb_build_object(
    'flag', f.id, 'message', f.message_id, 'draft', f.draft_id, 'profile', f.profile_id, 'reason', f.reason,
    'urgent', case when public.serious_reason(f.reason) then true end,
    'title', case when public.serious_reason(f.reason) then 'An urgent report' else 'A new report' end, 'href', '/staff'))
  from (select m.profile_id as id from public.moderators m where m.game_id is null
          or (m.game_id = f.game_id and m.appointed_at is not null and not public.serious_reason(f.reason))
        union select p.id from public.profiles p where p.is_founder) s
  where s.id is distinct from public.flag_about(f)
$$;
revoke execute on function public.report_notify(public.flags) from public, anon, authenticated;

create or replace function public.report_place(f public.flags) returns text
language sql stable security definer set search_path = public as $$
  select case when f.profile_id is not null then 'a villager''s profile' else concat_ws(' › ',
    coalesce((select coalesce(g.short_title, g.title) from public.games g where g.id = f.game_id),
             case (select m.scope from public.chat_messages m where m.id = f.message_id) when 'site' then 'the site forum' when 'talk' then 'Village talk' else 'Village' end),
    case when f.message_id is not null then (select t.name from public.chat_messages m
           join public.chat_messages p on m.thread_key = 'post:' || p.id join public.chat_topics t on t.id = p.topic_id where m.id = f.message_id)
         when f.draft_id is not null then (select d.title from public.drafts d where d.id = f.draft_id)
         when f.question_id is not null then 'a question' when f.video_id is not null then 'a video'
         when f.tier_placement_id is not null then 'a tier list' when f.community_id is not null then 'a community link' when f.sheet_id is not null then 'a shared sheet' end) end
$$;

-- As before: only who may close it does. A game's mod closing theirs leaves a serious one on the same message open.
-- When it was closed is the database's to say, once: the time a browser sends isn't kept.
create or replace function public.flags_closing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.may_close_flag(old) then
    if old.status = 'open' and new.status <> 'open' then new.handled_at := now();
    elsif auth.uid() is not null then new.handled_at := old.handled_at; end if;
    return new;
  end if;
  return null;  -- this report stays as it was; whatever closed it carries on
end $$;
create or replace trigger flags_closing before update of status, handled_at on public.flags
  for each row when (old.status is distinct from new.status or old.handled_at is distinct from new.handled_at) execute function public.flags_closing();

create or replace function public.handle_report(p_flag bigint, p_hide boolean default false, p_why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  me  uuid := auth.uid();
  f   public.flags%rowtype;
  why text := nullif(btrim(coalesce(p_why, '')), '');
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into f from public.flags where id = p_flag for update;
  -- The same words for "not there", "not yours to handle" and "it's about you", so nothing is learned.
  if f.id is null or not public.may_close_flag(f) then
    raise exception 'That report isn''t yours to handle.' using errcode = 'P0001';
  end if;
  if f.status <> 'open' then raise exception 'Someone already handled this one.' using errcode = 'P0001'; end if;
  if char_length(why) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  if p_hide and f.message_id is null and f.sheet_id is null then raise exception 'Only a message or a sheet can be hidden here.' using errcode = 'P0001'; end if;
  if not public.count_write('report_handle', me, 300, interval '1 hour') then
    raise exception 'Slow down a little: 300 reports an hour at most.' using errcode = 'P0001';
  end if;
  if p_hide then
    update public.chat_messages set removed_at = now(), removed_by = me where id = f.message_id and removed_at is null;
    -- One that waits is hidden for good by closing the report it waits for, in the name of whoever decides.
    if public.runs_village(me) and public.serious_reason(f.reason) then
      update public.chat_messages set held_at = null, removed_at = now(), removed_by = me where id = f.message_id and held_at is not null and removed_at = held_at;
      if found then
        perform public.hold_news(f.message_id, 'Your message stays hidden', 'The Village Staff read it and decided not to bring it back.');
      end if;
    end if;
    update public.player_sheets s set hidden_at = now(), hidden_by = me where s.id = f.sheet_id and s.hidden_at is null;
    if f.sheet_id is not null and found then
      perform public.mod_note('sheet_hidden', f.game_id, (select s.profile_id from public.player_sheets s where s.id = f.sheet_id), p_flag => f.id, p_ref => f.sheet_id::text, p_reason => why);
    end if;
  end if;
  update public.flags x set status = 'resolved', handled_by = me, handled_at = now(), handled_note = why
  where x.status = 'open'
    -- Closing an everyday report leaves the serious ones about the same thing open: they're read for themselves.
    and (public.serious_reason(f.reason) or not public.serious_reason(x.reason))
    and (x.message_id, x.draft_id, x.question_id, x.video_id, x.tier_placement_id, x.community_id, x.sheet_id, x.profile_id)
        is not distinct from (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id, f.sheet_id, f.profile_id);
end $$;

-- 5. The Staff room --------------------------------------------------------------------------------------------------------
-- As before, serious ones first, plus the person, whether the message waits, and whether it's serious (new columns, so it's made again).
drop function if exists public.staff_reports();
create function public.staff_reports()
returns table (id bigint, at timestamptz, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean,
               message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid,
               body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text, wants_update boolean, sheet_id uuid,
               profile_id uuid, urgent boolean, held boolean, author_username text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare village boolean := auth.uid() is not null and public.runs_village(auth.uid());
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  select f.id, f.created_at, f.reason, case when ok.act then f.note end, f.game_id, r.id, coalesce(nullif(r.display_name, ''), r.username),
         ok.act,
         f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id,
         case when ok.reads then left(coalesce(f.profile_named, m.body, d.title, q.body, t.reason, c.name, c.pitch,
           s.title || coalesce(': ' || (select string_agg((k ->> 'name') || coalesce(' (' || (select string_agg(n ->> 'name', ', ') from jsonb_array_elements(k -> 'chips') n) || ')', ''), ' · ')
                                        from jsonb_array_elements(s.sheet -> 'own') k), '')), 500) end,
         coalesce(m.spoiler, q.spoiler, false), m.removed_at is not null or s.hidden_at is not null,
         case when ok.reads then coalesce(m.attachments, '[]'::jsonb) else '[]'::jsonb end,
         a.id, coalesce(nullif(a.display_name, ''), a.username), f.wants_update, f.sheet_id,
         f.profile_id, public.serious_reason(f.reason), village and m.held_at is not null, a.username
  from public.flags f
  left join public.chat_messages m on m.id = f.message_id
  cross join lateral (select x.act, (x.act or m.removed_at is null) and (m.held_at is null or village) as reads from (select public.may_close_flag(f) as act) x) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.player_sheets s on s.id = f.sheet_id
  left join public.profiles a on a.id = public.flag_about(f)
  where f.status = 'open' and public.may_know_flag(f)
  order by public.serious_reason(f.reason) desc, f.created_at desc
  limit 200;
end $$;
revoke execute on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

-- A few words in the longer ones, as they are in the database now.
do $patch$
declare
  c     record;
  def   text;
  times int;
  mine  constant text := 'public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)';
begin
  for c in select * from (values
    (1, 'public.staff_feed(timestamptz, int)', 3, 'public.may_close_report(f.game_id)', 'public.may_close_flag(f)'),
    (2, 'public.staff_feed(timestamptz, int)', 2, 'not ' || mine, 'public.may_know_flag(f)'),
    (3, 'public.staff_feed(timestamptz, int)', 1, 'where c.removed_at is not null and c.removed_at < b', 'where c.removed_at is not null and c.held_at is null and c.removed_at < b'),
    (4, 'public.staff_stats()', 1, 'not ' || mine, 'public.may_know_flag(f)'),
    -- The log: a line about a serious report, and the name somebody had, are for whoever runs the village.
    (5, 'public.staff_log(bigint, int, text, uuid)', 1, 'and not (l.target is not distinct from auth.uid()',
        'and (not l.serious or public.runs_village(auth.uid()))' || E'\n    and not (l.target is not distinct from auth.uid()'),
    (6, 'public.staff_log(bigint, int, text, uuid)', 1, 'l.message_id, l.draft_id, l.subject,',
        'l.message_id, l.draft_id, case when l.action <> ''name_reset'' or public.runs_village(auth.uid()) then l.subject end,'),
    (7, 'public.staff_log(bigint, int, text, uuid)', 1, 'f.tier_placement_id, f.community_id)', 'f.tier_placement_id, f.community_id, f.sheet_id, f.profile_id)'),
    (8, 'public.staff_log(bigint, int, text, uuid)', 1, 'one.tier_placement_id, one.community_id)', 'one.tier_placement_id, one.community_id, one.sheet_id, one.profile_id)'),
    -- What's written in the log: nothing when a message starts to wait or comes back (its report has its own line), one line when it's hidden.
    (9, 'public.log_mod_action()', 1, 'if (o ->> ''removed_at'' is null) <> (n ->> ''removed_at'' is null) then',
        'if o ->> ''held_at'' is distinct from n ->> ''held_at'' then' || E'\n' ||
        '        if n ->> ''held_at'' is null and n ->> ''removed_at'' is not null and n ->> ''removed_by'' = me::text and o ->> ''removed_by'' is null then' || E'\n' ||
        '          perform public.mod_note(''message_hidden'', g, whom, (r ->> ''id'')::bigint);' || E'\n' ||
        '        end if;' || E'\n' ||
        '      elsif (o ->> ''removed_at'' is null) <> (n ->> ''removed_at'' is null) then'),
    (10, 'public.log_mod_action()', 1, 'n ->> ''community_id'', n ->> ''sheet_id'')', 'n ->> ''community_id'', n ->> ''sheet_id'', n ->> ''profile_id'')'),
    (11, 'public.log_mod_action()', 1, 'coalesce((select s.profile_id from public.player_sheets s where s.id = (n ->> ''sheet_id'')::uuid),',
        'coalesce((n ->> ''profile_id'')::uuid, (select s.profile_id from public.player_sheets s where s.id = (n ->> ''sheet_id'')::uuid),'),
    (12, 'public.report_news()', 1, 'when ''wrong'' then ''Wrong or made up'' else', 'when ''wrong'' then case when new.profile_id is not null then ''Pretends to be someone else'' else ''Wrong or made up'' end when ''threat'' then ''Threat or harassment'''
        || ' when ''self_harm'' then ''Someone may hurt themselves'' when ''child'' then ''A child''''s safety'' when ''private'' then ''Private information'' else'),
    -- Closing everything on one message: a line for each kind, so a serious one is never told under another's.
    (13, 'public.log_mod_action()', 1, 'l.action = act and l.ref = thing) then', 'l.action = act and l.ref = thing'
        || E'\n          and l.serious = public.serious_reason(n ->> ''reason'')) then'),
    -- What a game's moderators see of its reports leaves the serious ones out.
    (14, 'public.reported_here(text)', 1, 'f.sheet_id is null and public.can_handle_report(g)', 'f.sheet_id is null and not public.serious_reason(f.reason) and public.can_handle_report(g)')
  ) as v (n, fn, places, was, now) order by n loop
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    continue when strpos(def, c.now) > 0;  -- already changed (this ran before)
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> c.places then
      raise exception 'Change % to % didn''t find its lines (found %, not %). Nothing was changed.', c.n, c.fn, times, c.places;
    end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;

-- 6. Resetting a name -------------------------------------------------------------------------------------------------------
-- As before, plus: one the staff reset stays for 7 days, and a reset isn't counted as a change of the staff member's own.
create or replace function public.profile_names_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); kept timestamptz;
begin
  if me is null then return new; end if;  -- signing up (handle_new_user picks the name) and the SQL Editor
  if new.display_name is distinct from old.display_name then
    new.display_name := public.tidy_name(new.display_name);
    if new.display_name is null or char_length(new.display_name) > 40 then
      raise exception 'Your name needs 1 to 40 characters.' using errcode = 'P0001';
    end if;
  end if;
  if (new.display_name, new.username) is not distinct from (old.display_name, old.username) then return new; end if;
  if me = new.id then
    select max(w.at) into kept from public.write_log w where w.who = me and w.at > now() - interval '7 days'
      and ((w.kind = 'locked_name' and new.display_name is distinct from old.display_name) or (w.kind = 'locked_username' and new.username is distinct from old.username));
    if kept is not null then
      raise exception 'The Village Staff reset this one. You can pick another from %.', to_char((kept + interval '7 days') at time zone 'UTC', 'FMDD Mon, HH24:MI') || ' UTC' using errcode = 'P0001';
    end if;
  end if;
  if new.display_name is distinct from old.display_name and public.name_key(new.display_name) = '' then
    raise exception 'Your name needs at least one letter or number.' using errcode = 'P0001';
  end if;
  if not public.runs_village(me) and (
       (new.display_name is distinct from old.display_name and public.staff_like_name(new.display_name, me))
    or (new.username is distinct from old.username and public.staff_like_name(new.username, me))) then
    raise exception 'That name could pass for the people who run the village. Try another.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('profile_names'));  -- one at a time, so two people can't take the same name at once
  if new.display_name is distinct from old.display_name and public.name_taken(new.display_name, new.id) then
    raise exception 'Another villager goes by that name. Add something to make it yours.' using errcode = 'P0001';
  end if;
  if new.username is distinct from old.username and public.name_taken(new.username, new.id, false) then
    raise exception 'Another villager goes by that username as their name. Try another.' using errcode = 'P0001';
  end if;
  if me = new.id and not public.count_write('name', me, 10, interval '7 days') then
    raise exception 'Slow down a little: 10 name changes a week at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Gives back what they're called now.
create or replace function public.reset_name(who uuid, what text, why text) returns text
language plpgsql security definer set search_path = public as $$
declare
  me     uuid := auth.uid();
  words  text := btrim(coalesce(why, ''));
  p      public.profiles%rowtype;
  nm     text;
  handle text;
begin
  if me is null or not public.runs_village(me) then raise exception 'Only an ArchMod or the Admin can reset a name.' using errcode = 'P0001'; end if;
  if what is null or what not in ('name', 'username', 'both') then raise exception 'Pick the name, the username or both.' using errcode = 'P0001'; end if;
  if char_length(words) not between 3 and 300 then raise exception 'Say why, in 3 to 300 characters. They''ll see it.' using errcode = 'P0001'; end if;
  select * into p from public.profiles where id = who for update;
  if p.id is null then raise exception 'That villager isn''t here.' using errcode = 'P0001'; end if;
  if who = me then raise exception 'That''s you. You can change your name on your profile.' using errcode = 'P0001'; end if;
  if p.is_founder or (public.runs_village(who) and not exists (select 1 from public.profiles a where a.id = me and a.is_founder)) then
    raise exception 'The Admin''s name is theirs, and only the Admin can reset an ArchMod''s.' using errcode = 'P0001';
  end if;
  nm := p.display_name; handle := p.username;
  if what in ('name', 'both') and nullif(p.display_name, '') is not null and p.display_name !~ '^Villager( [0-9]+)?$' then
    nm := public.first_name_free('Villager', who);
    if nm is null then raise exception 'There''s no free name right now. Try again later.' using errcode = 'P0001'; end if;
  end if;
  if what in ('username', 'both') and p.username !~ '^villager_[0-9a-f]{8,15}$' then
    handle := 'villager_' || substr(replace(who::text, '-', ''), 1, 8);
    while exists (select 1 from public.profiles x where x.username = handle and x.id <> who) or public.name_taken(handle, who, false) loop
      handle := 'villager_' || substr(md5(gen_random_uuid()::text), 1, 15);
    end loop;
  end if;
  if (nm, handle) is not distinct from (p.display_name, p.username) then
    raise exception 'There''s nothing to reset: that''s already the name the village gives.' using errcode = 'P0001';
  end if;
  if not public.count_write('reset_name', me, 60, interval '1 day') then
    raise exception 'Slow down a little: 60 name resets a day at most.' using errcode = 'P0001';
  end if;
  update public.profiles set display_name = nm, username = handle where id = who;
  delete from public.write_log w where w.who = reset_name.who and ((w.kind = 'locked_name' and nm is distinct from p.display_name) or (w.kind = 'locked_username' and handle <> p.username));
  insert into public.write_log (who, kind)
  select reset_name.who, k.kind from (values ('locked_name', nm is distinct from p.display_name), ('locked_username', handle <> p.username)) as k (kind, done) where k.done;
  perform public.mod_note('name_reset', null, who,
    p_ref => case when nm is distinct from p.display_name and handle <> p.username then 'both' when handle <> p.username then 'username' else 'name' end,
    p_subject => concat_ws(' · ', case when nm is distinct from p.display_name then p.display_name end, case when handle <> p.username then p.username end), p_reason => words);
  insert into public.inbox (profile_id, type, payload) values (who, 'name_reset', jsonb_build_object(
    'title', 'The Village Staff reset your ' || case when nm is distinct from p.display_name then 'name' else 'username' end,
    'body', 'You''re ' || coalesce(nullif(nm, ''), handle) || ' for now. Why: ' || words || ' You can pick another in 7 days.', 'name', coalesce(nullif(nm, ''), handle), 'reason', words, 'href', '/me'));
  return coalesce(nullif(nm, ''), handle);
end $$;
revoke execute on function public.reset_name(uuid, text, text) from public, anon;
grant execute on function public.reset_name(uuid, text, text) to authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  (select pg_get_constraintdef(oid) like '%self_harm%' from pg_constraint where conname = 'flags_reason_check')
    and public.serious_reason('child') and not public.serious_reason('spam')                                                      as the_four_reasons,
  (select count(*) = 2 and bool_and(qual like '%may_close_flag%') from pg_policies
     where schemaname = 'public' and tablename = 'flags' and policyname in ('read flags', 'mods handle flags'))                   as the_table_asks_who_its_for,
  (select bool_and(pg_get_functiondef(f::regprocedure) ~ 'may_(know|close)_flag|serious_reason|l\.serious')
     from unnest(array['public.report_notify(public.flags)', 'public.handle_report(bigint, boolean, text)', 'public.staff_reports()', 'public.flags_closing()',
       'public.staff_feed(timestamptz, int)', 'public.staff_stats()', 'public.staff_log(bigint, int, text, uuid)', 'public.reported_here(text)']) f) as so_do_the_functions,
  (select qual like '%held_at IS NOT NULL%' and qual like '%is_village_moderator%' and qual like '%is_founder%' from pg_policies where schemaname = 'public' and tablename = 'chat_messages' and policyname = 'read chat')
    and not has_column_privilege('authenticated', 'public.chat_messages', 'held_at', 'update')
    and (select count(*) = 2 from pg_trigger where tgrelid = 'public.flags'::regclass and tgname in ('flags_hold', 'flags_hold_closed'))
    and (select qual like '%held_at IS NULL%' from pg_policies where schemaname = 'public' and tablename = 'chat_message_edits' and policyname = 'moderators read earlier words')  as messages_can_wait,
  exists (select 1 from pg_trigger where tgrelid = 'public.mod_log'::regclass and tgname = 'mod_log_serious' and tgenabled = 'O')          as the_log_knows_them,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'flags' and column_name = 'profile_id')  as people_can_be_reported,
  has_function_privilege('authenticated', 'public.reset_name(uuid, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.reset_name(uuid, text, text)', 'execute')                                       as names_can_be_reset,
  not exists (select 1 from unnest(array['public.serious_reason(text)', 'public.holding_reason(text)', 'public.flag_about(public.flags)', 'public.may_know_flag(public.flags)',
      'public.hold_reported(public.flags)', 'public.hold_news(bigint, text, text)', 'public.flags_hold()', 'public.mod_log_serious()', 'public.report_notify(public.flags)', 'public.runs_village(uuid)']) f,
    unnest(array['anon', 'authenticated']) r where has_function_privilege(r, f, 'execute'))                                        as inner_parts_are_private;
