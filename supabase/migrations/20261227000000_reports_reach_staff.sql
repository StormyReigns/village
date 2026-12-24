-- Reports reach staff (Matt, 2026-12-24; docs/staff.md, "Reports"). Safe to run twice.
-- Run after 20261226000000_seed_content.sql, in the SQL Editor as usual. The site works before and after it.
--
-- Until now a report only wrote a row in flags; nothing told anyone. After this:
--   a new report     puts a notice ('report_new') in the inbox of everyone who can act on it: the game's moderators, the
--                    Village-wide moderators and the Founder; outside a game, the last two. Never the person reported,
--                    even when they're staff. The notice doesn't name the reporter.
--   handling it      marks those notices read, whichever way it was handled (Staff Room, Notice Board, hiding it).
--   staff_reports()  every open report, for the block on top of the Staff Room. All staff read it; can_act says who may act.
--                    Who reported, their note, and a hidden message's words go only to those who may act: anyone can start
--                    a game and be its moderator, so a second account would otherwise tell a reported person who did it.
--                    The site feed follows the same rule.
--   handle_report()  closes every open report on the same thing, with an optional reason, and can hide the message.
--   the person reported, if they're staff, can't read reports about themself anywhere (table, feed, counts, list), and
--                    can't close them. Before this, a moderator could read who had reported them.
--   flags            players only add reports; moderators only change status, handled_by and handled_at. The reason given
--                    for handling one (handled_note) is read through the staff functions, never by the reporter.
-- Reports open now get their notices too, so the one waiting since Dec 24 will ping.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null or to_regprocedure('public.is_staff()') is null
     or to_regclass('public.inbox') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'scope')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'flags' and column_name = 'community_id') then
    raise exception 'Run 20261222000000_chat_data.sql and everything before it first.';
  end if;
end $$;

alter table public.flags add column if not exists handled_note text;
alter table public.flags drop constraint if exists flags_handled_note_size;
alter table public.flags add constraint flags_handled_note_size check (char_length(handled_note) <= 300);

-- 1. Who may act, and who it's about ------------------------------------------------------------------------------------
-- A game's moderators for its reports; Village-wide moderators and the Founder for every one (no game: only them).
create or replace function public.can_handle_report(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.is_moderator(g)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder))
$$;
revoke execute on function public.can_handle_report(text) from public, anon;
grant execute on function public.can_handle_report(text) to authenticated;

-- Whose words or work a report is about. Internal.
create or replace function public.flag_target_author(mid bigint, did uuid, qid uuid, vid uuid, tid uuid, cid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case
    when mid is not null then (select author_id from public.chat_messages where id = mid)
    when did is not null then (select author_id from public.drafts where id = did)
    when qid is not null then (select asked_by from public.questions where id = qid)
    when vid is not null then (select added_by from public.videos where id = vid)
    when tid is not null then (select l.profile_id from public.tier_placements p join public.tier_lists l on l.id = p.list_id where p.id = tid)
    when cid is not null then (select listed_by from public.communities where id = cid) end
$$;
revoke execute on function public.flag_target_author(bigint, uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- Whether that's the person asking. It says only that something is theirs, never that it was reported.
create or replace function public.flag_about_me(mid bigint, did uuid, qid uuid, vid uuid, tid uuid, cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.flag_target_author(mid, did, qid, vid, tid, cid) = auth.uid(), false)
$$;
revoke execute on function public.flag_about_me(bigint, uuid, uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.flag_about_me(bigint, uuid, uuid, uuid, uuid, uuid) to authenticated;

-- 2. The table: add a report, read your own or your games', close one ---------------------------------------------------
drop policy if exists "report things" on public.flags;
create policy "report things" on public.flags for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and handled_by is null and handled_at is null and handled_note is null);
drop policy if exists "read flags" on public.flags;
create policy "read flags" on public.flags for select to authenticated
  using (reporter_id = auth.uid() or (public.can_handle_report(game_id)
    and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id)));
drop policy if exists "mods handle flags" on public.flags;
create policy "mods handle flags" on public.flags for update to authenticated
  using (public.can_handle_report(game_id) and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id))
  with check (public.can_handle_report(game_id) and handled_by = auth.uid() and status in ('resolved', 'dismissed')
    and not public.flag_about_me(message_id, draft_id, question_id, video_id, tier_placement_id, community_id));
-- Visitors keep reading (and get no rows): a live line that names this table would fail for them otherwise.
revoke all on public.flags from public, anon, authenticated;
grant select (id, game_id, message_id, draft_id, question_id, video_id, tier_placement_id, community_id, reason, note, reporter_id, status, handled_by, handled_at, created_at)
  on public.flags to anon, authenticated;
grant insert on public.flags to authenticated;
grant update (status, handled_by, handled_at) on public.flags to authenticated;

-- 3. The notices --------------------------------------------------------------------------------------------------------
create index if not exists inbox_report_idx on public.inbox ((payload ->> 'flag')) where type = 'report_new';

create or replace function public.report_notify(f public.flags) returns void
language sql security definer set search_path = public as $$
  insert into public.inbox (profile_id, game_id, type, payload)
  select s.id, f.game_id, 'report_new', jsonb_strip_nulls(jsonb_build_object(
    'flag', f.id, 'message', f.message_id, 'draft', f.draft_id, 'reason', f.reason, 'title', 'A new report', 'href', '/staff'))
  from (select m.profile_id as id from public.moderators m where m.game_id is null or m.game_id = f.game_id
        union select p.id from public.profiles p where p.is_founder) s
  where s.id is distinct from public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
$$;
revoke execute on function public.report_notify(public.flags) from public, anon, authenticated;

create or replace function public.report_news() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.report_notify(new);
    elsif tg_op = 'UPDATE' then
      update public.inbox set read_at = now() where type = 'report_new' and payload ->> 'flag' = new.id::text and read_at is null;
    else
      delete from public.inbox where type = 'report_new' and payload ->> 'flag' = old.id::text;
    end if;
  exception when others then
    -- Never lose a report, or block handling one, over its notices.
    raise warning 'Notices for report % not updated: %', coalesce(new.id, old.id), sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.report_news() from public, anon, authenticated;
drop trigger if exists flags_news on public.flags;
create trigger flags_news after insert or delete on public.flags
  for each row execute function public.report_news();
drop trigger if exists flags_news_handled on public.flags;
create trigger flags_news_handled after update of status on public.flags
  for each row when (old.status = 'open' and new.status <> 'open') execute function public.report_news();

-- 4. The Staff Room's block: every open report, newest first -------------------------------------------------------------
create or replace function public.staff_reports()
returns table (id bigint, at timestamptz, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean,
               message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid,
               body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  select f.id, f.created_at, f.reason, case when ok.act then f.note end, f.game_id, r.id, coalesce(nullif(r.display_name, ''), r.username),
         ok.act,
         f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id,
         case when ok.act or m.removed_at is null then left(coalesce(m.body, d.title, q.body, t.reason, c.name, c.pitch), 500) end,
         coalesce(m.spoiler, q.spoiler, false), m.removed_at is not null,
         case when ok.act or m.removed_at is null then coalesce(m.attachments, '[]'::jsonb) else '[]'::jsonb end,
         a.id, coalesce(nullif(a.display_name, ''), a.username)
  from public.flags f
  cross join lateral (select public.can_handle_report(f.game_id) as act) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.chat_messages m on m.id = f.message_id
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.profiles a on a.id = public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
  where f.status = 'open' and a.id is distinct from auth.uid()
  order by f.created_at desc
  limit 200;
end $$;
revoke execute on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

-- 5. Handled, or hidden ---------------------------------------------------------------------------------------------------
-- Closes every open report on the same thing. p_hide also hides the message, as a moderator's Remove does (remove_message
-- is only for your own). 300 an hour.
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
  if f.id is null or not public.can_handle_report(f.game_id)
     or public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id) then
    raise exception 'That report isn''t yours to handle.' using errcode = 'P0001';
  end if;
  if f.status <> 'open' then raise exception 'Someone already handled this one.' using errcode = 'P0001'; end if;
  if char_length(why) > 300 then raise exception '300 characters at most.' using errcode = 'P0001'; end if;
  if p_hide and f.message_id is null then raise exception 'Only a message can be hidden here.' using errcode = 'P0001'; end if;
  if not public.count_write('report_handle', me, 300, interval '1 hour') then
    raise exception 'Slow down a little: 300 reports an hour at most.' using errcode = 'P0001';
  end if;
  if p_hide then
    update public.chat_messages set removed_at = now(), removed_by = me where id = f.message_id and removed_at is null;
  end if;
  update public.flags x set status = 'resolved', handled_by = me, handled_at = now(), handled_note = why
  where x.status = 'open'
    and (x.message_id, x.draft_id, x.question_id, x.video_id, x.tier_placement_id, x.community_id)
        is not distinct from (f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id);
end $$;
revoke execute on function public.handle_report(bigint, boolean, text) from public, anon;
grant execute on function public.handle_report(bigint, boolean, text) to authenticated;

-- 6. The feed and the numbers: as before (20261205000000_staff_room.sql), without reports about whoever is looking, and
-- with the reason a report was handled --------------------------------------------------------------------------------------
create or replace function public.staff_feed(before timestamptz default null, lim int default 60)
returns table (at timestamptz, kind text, game_id text, who uuid, who_name text, title text, detail text,
               draft_id uuid, card_id uuid, block_key text, message_id bigint, ref_id bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  b timestamptz := coalesce(before, now() + interval '1 minute');
  n int := least(greatest(coalesce(lim, 60), 1), 200);
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return query
  with ev as (
    -- Drafts decided: published (or removed), declined, hidden.
    (select d.decided_at as at,
            case when d.status = 'stable' and d.action = 'remove' then 'removed'
                 when d.status = 'stable' then 'published'
                 when d.status = 'declined' then 'declined' else 'hidden' end as kind,
            d.game_id, d.decided_by as who, d.title, d.decline_reason as detail,
            d.id as draft_id, d.card_id, d.block_key, null::bigint as message_id, null::bigint as ref_id
     from public.drafts d
     where d.decided_at is not null and d.decided_at < b and d.status in ('stable', 'declined', 'removed') and d.batch_id is null
     order by d.decided_at desc limit n)
    union all
    -- Entries brought back (restore_entry writes a note with restored: true).
    (select c.created_at, 'restored', c.game_id, c.author_id, c.body, null, c.linked_draft_id, null::uuid, c.block_key, c.id, null::bigint
     from public.chat_messages c
     where c.kind = 'system' and c.event ->> 'restored' = 'true' and c.created_at < b
     order by c.created_at desc limit n)
    union all
    -- Chat messages hidden by a moderator.
    (select c.removed_at, 'chat_hidden', c.game_id, c.removed_by, left(c.body, 140), null, null::uuid, null::uuid, c.block_key, c.id, null::bigint
     from public.chat_messages c
     where c.removed_at is not null and c.removed_at < b and c.removed_by is not null and c.removed_by <> c.author_id
     order by c.removed_at desc limit n)
    union all
    -- Flags: coming in, and handled.
    (select f.created_at, 'flag', f.game_id, case when public.can_handle_report(f.game_id) then f.reporter_id end, f.reason,
            case when public.can_handle_report(f.game_id) then left(f.note, 140) end, f.draft_id, null::uuid, null::text, f.message_id, f.id
     from public.flags f where f.created_at < b
       and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
     order by f.created_at desc limit n)
    union all
    (select f.handled_at, 'report_handled', f.game_id, f.handled_by, f.reason, concat_ws(': ', f.status, case when public.can_handle_report(f.game_id) then f.handled_note end), f.draft_id, null::uuid, null::text, f.message_id, f.id
     from public.flags f where f.handled_at is not null and f.handled_at < b
       and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)
     order by f.handled_at desc limit n)
    union all
    -- "Was this right?" reports from the app (signed-out ones have no reporter).
    (select r.created_at, 'report', r.game_id, r.reporter_id, r.kind, left(r.body, 140), r.draft_id, r.card_id, null::text, null::bigint, r.id
     from public.reports r where r.created_at < b order by r.created_at desc limit n)
    union all
    -- Games started and launched.
    (select g.created_at, 'game_started', g.id, g.created_by, g.title, null, null::uuid, null::uuid, null::text, null::bigint, null::bigint
     from public.games g where g.created_by is not null and g.created_at < b order by g.created_at desc limit n)
    union all
    (select g.launched_at, 'game_launched', g.id, null::uuid, g.title, null, null::uuid, null::uuid, null::text, null::bigint, null::bigint
     from public.games g where g.launched_at is not null and g.launched_at < b order by g.launched_at desc limit n)
    union all
    -- A villager's first Draft anywhere.
    (select f.created_at, 'first_draft', f.game_id, f.author_id, f.title, null, f.id, f.card_id, f.block_key, null::bigint, null::bigint
     from (select distinct on (d.author_id) d.* from public.drafts d order by d.author_id, d.created_at) f
     where f.created_at < b order by f.created_at desc limit n)
  )
  select ev.at, ev.kind, ev.game_id, ev.who, coalesce(nullif(p.display_name, ''), p.username), ev.title, ev.detail,
         ev.draft_id, ev.card_id, ev.block_key, ev.message_id, ev.ref_id
  from ev left join public.profiles p on p.id = ev.who
  order by ev.at desc
  limit n;
end $$;
revoke execute on function public.staff_feed(timestamptz, int) from public, anon;
grant execute on function public.staff_feed(timestamptz, int) to authenticated;

create or replace function public.staff_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'The Staff room is for moderators.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'villagers', (select count(*) from public.profiles),
    'new_this_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_this_week', (select count(distinct a) from (
        select author_id as a from public.chat_messages where created_at > now() - interval '7 days' and kind = 'chat'
        union select author_id from public.drafts where created_at > now() - interval '7 days') s),
    'games_live', (select count(*) from public.games where status <> 'draft'),
    'games_building', (select count(*) from public.games where status = 'draft'),
    'published_this_week', (select count(*) from public.drafts where status = 'stable' and decided_at > now() - interval '7 days'),
    'games', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'title', g.title, 'status', g.status,
        'mine', public.is_moderator(g.id),
        'waiting', (select count(*) from public.drafts d where d.game_id = g.id and d.status in ('checking', 'open', 'approved') and d.batch_id is null),
        'flags', (select count(*) from public.flags f where f.game_id = g.id and f.status = 'open'
                    and not public.flag_about_me(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)),
        'notices', (select count(*) from public.reports r where r.game_id = g.id and r.status = 'notice'))
        order by g.title) from public.games g), '[]'::jsonb));
end $$;
revoke execute on function public.staff_stats() from public, anon;
grant execute on function public.staff_stats() to authenticated;

-- 7. Reports already waiting get their notices (once) -----------------------------------------------------------------------
do $$
declare f public.flags;
begin
  for f in select * from public.flags x where x.status = 'open'
           and not exists (select 1 from public.inbox i where i.type = 'report_new' and i.payload ->> 'flag' = x.id::text) loop
    perform public.report_notify(f);
  end loop;
end $$;

-- 8. Readout (every column should say true) ---------------------------------------------------------------------------------
select
  (select count(*) = 2 from pg_trigger where tgrelid = 'public.flags'::regclass and tgname in ('flags_news', 'flags_news_handled'))  as reports_ping_staff,
  not exists (select 1 from public.flags f where f.status = 'open'
    and not exists (select 1 from public.inbox i where i.type = 'report_new' and i.payload ->> 'flag' = f.id::text)
    and exists (select 1 from public.moderators m where (m.game_id is null or m.game_id = f.game_id) and m.profile_id is distinct from
      public.flag_target_author(f.message_id, f.draft_id, f.question_id, f.video_id, f.tier_placement_id, f.community_id)))          as waiting_ones_pinged,
  has_function_privilege('authenticated', 'public.staff_reports()', 'execute')
    and has_function_privilege('authenticated', 'public.handle_report(bigint, boolean, text)', 'execute')                            as staff_can_use_them,
  not has_function_privilege('anon', 'public.staff_reports()', 'execute')
    and not has_function_privilege('anon', 'public.handle_report(bigint, boolean, text)', 'execute')                                 as visitors_cannot,
  not has_function_privilege('authenticated', 'public.flag_target_author(bigint, uuid, uuid, uuid, uuid, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.report_notify(public.flags)', 'execute')                                 as inner_parts_are_private,
  not has_table_privilege('authenticated', 'public.flags', 'delete') and not has_table_privilege('anon', 'public.flags', 'insert')
    and not has_column_privilege('authenticated', 'public.flags', 'reporter_id', 'update')                                           as reports_cannot_be_rewritten,
  not has_column_privilege('authenticated', 'public.flags', 'handled_note', 'select')                                                as handling_reasons_are_staff_only;
