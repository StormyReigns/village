-- A message reported by someone without an account (docs/staff.md, "Reports"). Safe to run twice.
-- Run after 20270130000000, in the SQL Editor as usual, before or after the site that goes with it: until it's run, the form for visitors
--   says it couldn't be sent and keeps what they wrote, and everything else is as before.
-- Running it changes, sends, hides and deletes nothing that's there.
--
-- What it changes:
-- 1. flags.reporter_id may be empty: that's a report from a visitor. A villager's own report still needs their own id (its policy is unchanged).
-- 2. visitor_reports: for those, a scrambled number of the device (one open report per device and message) and the email they left, if any.
--    Nobody can read the table from the site; the email comes only through staff_reports, and only to the ArchMods and the Admin.
-- 3. send_visitor_report: how the site's server sends one, after its check. Only the server can call it. Messages only, five reasons.
--    Only about what a visitor can read: not hidden, not made-up content, not in a game that was taken down.
--    A day: 5 for a device, 20 for an address, 200 from checked visitors and 50 from ones nobody could check, counted apart.
--    Of those, "Private details" at most 40 a day (30 checked, 10 unchecked): they stand above villagers' ordinary reports on staff's list.
--    A message with 3 open ones from visitors takes no more (private details are counted apart, so 3 of the others can't keep one out,
--    and one with an email always comes through: it may be from the person whose details they are).
-- 4. report_news and hold_reported: no thank-you where there's no inbox, and a stranger's word never hides a message (staff are told at once,
--    as for any report). A few words changed inside each, as it is in the database now.
-- 5. staff_reports: as before, plus "visitor" and "contact_email" (new columns, so it's made again). Visitors' come after villagers', so a flood
--    of them can't push those off the list.
-- 6. forget_visitors: each night, the email and device number of a report closed 14 days ago go, and the scrambled device and address numbers
--    the daily counts use, once they're a day old (the rights form's too: it cleared them only when the next form came).
--    The report itself stays. To stop it: select cron.unschedule('village-forget-visitors');
--
-- "Private details" is open to visitors and "A child's safety" isn't, on purpose: it's one of the five on the form Matt picked, and whoever's
--   details they are may well have no account. From a visitor neither could hide a message: hold_reported leaves at once when nobody signed it.
--
-- If an earlier migration is run again, run this again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.hold_reported(public.flags)') is null or to_regprocedure('public.concern_address_of(text)') is null
     or to_regprocedure('public.may_know_flag(public.flags)') is null then
    raise exception 'Run the migrations before this one first (up to 20270130000000).';
  end if;
end $$;

-- 1. A report nobody signed ---------------------------------------------------------------------------------------------
alter table public.flags alter column reporter_id drop not null;
alter table public.flags drop constraint if exists flags_visitor_message;
alter table public.flags add constraint flags_visitor_message check (reporter_id is not null or message_id is not null);

-- 2. What a visitor left ------------------------------------------------------------------------------------------------
create table if not exists public.visitor_reports (
  flag_id bigint primary key references public.flags (id) on delete cascade,
  device  uuid not null,
  email   text check (char_length(email) <= 200)
);
create index if not exists visitor_reports_device on public.visitor_reports (device);
alter table public.visitor_reports enable row level security;
revoke all on public.visitor_reports from public, anon, authenticated;
-- No policies: only send_visitor_report() writes it, and only staff_reports() reads it.

-- 3. Sending one --------------------------------------------------------------------------------------------------------
create or replace function public.send_visitor_report(p_message bigint, p_reason text, p_note text, p_email text, p_device uuid, p_address text, p_checked boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  everyone constant uuid := '00000000-0000-0000-0000-000000000000';
  known boolean := coalesce(p_checked, false); words text := btrim(coalesce(p_note, '')); mail text := btrim(coalesce(p_email, ''));
  addr uuid := public.concern_address_of(p_address); dev uuid; f bigint;
begin
  if p_device is null then raise exception 'Reload the page and try again.' using errcode = 'P0001'; end if;
  if p_reason is null or p_reason not in ('rude', 'spam', 'spoiler', 'private', 'other') then raise exception 'Pick what''s wrong with it.' using errcode = 'P0001'; end if;
  if char_length(words) > 500 then raise exception 'Keep what you add to 500 characters.' using errcode = 'P0001'; end if;
  if mail <> '' and (char_length(mail) > 200 or mail !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$') then
    raise exception 'That email address doesn''t look right. You can leave it empty.' using errcode = 'P0001';
  end if;
  -- What a visitor can read, and nothing else: the reading rules don't hold in here, so they're said again.
  if not exists (select 1 from public.chat_messages m where m.id = p_message and m.kind = 'chat' and m.removed_at is null and m.held_at is null
      and not public.is_seed(m.author_id) and (m.event ->> 'seed') is distinct from 'true'
      and (m.scope <> 'game' or exists (select 1 from public.games g where g.id = m.game_id and g.status <> 'archived'))) then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('visitor_report'));  -- one at a time, so the counts below hold
  dev := md5((select salt::text from public.concern_salt) || p_device::text)::uuid;
  -- Sent before and still waiting: it's there already.
  if exists (select 1 from public.visitor_reports v join public.flags x on x.id = v.flag_id
             where v.device = dev and x.message_id = p_message and x.status = 'open') then return; end if;
  -- Staff know by now: more of them would only bury the rest.
  if (p_reason <> 'private' or mail = '') and (select count(*) from public.flags x where x.message_id = p_message and x.status = 'open' and x.reporter_id is null
      and public.serious_reason(x.reason) = public.serious_reason(p_reason)) >= 3 then return; end if;
  if not public.count_write('visitor_report_device', dev, 5, interval '1 day')
     or (addr is not null and not public.count_write('visitor_report_address', addr, 20, interval '1 day')) then
    raise exception 'That''s all the reports you can send today without an account. Sign in to send more.' using errcode = 'P0001';
  end if;
  if not public.count_write(case when known then 'visitor_reports' else 'visitor_reports_unchecked' end, everyone, case when known then 200 else 50 end, interval '1 day')
     or (p_reason = 'private' and not public.count_write(case when known then 'visitor_report_private' else 'visitor_report_private_unchecked' end, everyone, case when known then 30 else 10 end, interval '1 day')) then
    raise exception 'A lot of reports came in today. Sign in to send yours now, or try again tomorrow.' using errcode = 'P0001';
  end if;

  insert into public.flags (message_id, reason, note, reporter_id) values (p_message, p_reason, nullif(words, ''), null) returning id into f;
  insert into public.visitor_reports (flag_id, device, email) values (f, dev, nullif(mail, ''));
end $$;
revoke execute on function public.send_visitor_report(bigint, text, text, text, uuid, text, boolean) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.send_visitor_report(bigint, text, text, text, uuid, text, boolean) to service_role;
  end if;
end $$;

-- 4. No inbox to write to, and nothing hidden on a stranger's word ---------------------------------------------------------
do $patch$
declare c record; def text; times int;
begin
  for c in select * from (values
    (1, 'public.report_news()', $a$if tg_op = 'INSERT' then
    -- Apart from$a$, $b$if tg_op = 'INSERT' and new.reporter_id is not null then
    -- Apart from$b$),
    (2, 'public.hold_reported(public.flags)', $a$if f.message_id is null or not$a$, $b$if f.message_id is null or f.reporter_id is null or not$b$)
  ) as v (n, fn, was, now) order by n loop
    -- Line endings don't count, so it doesn't matter how it was pasted.
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    c.was := replace(c.was, E'\r', ''); c.now := replace(c.now, E'\r', '');
    continue when strpos(def, c.now) > 0;  -- already changed (this ran before)
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> 1 then raise exception 'Change % to % didn''t find its lines (found %, not 1). Nothing was changed.', c.n, c.fn, times; end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;

-- 5. The Staff room -----------------------------------------------------------------------------------------------------
drop function if exists public.staff_reports();
create function public.staff_reports()
returns table (id bigint, at timestamptz, reason text, note text, game_id text, reporter_id uuid, reporter_name text, can_act boolean,
               message_id bigint, draft_id uuid, question_id uuid, video_id uuid, tier_placement_id uuid, community_id uuid,
               body text, spoiler boolean, hidden boolean, attachments jsonb, author_id uuid, author_name text, wants_update boolean, sheet_id uuid,
               profile_id uuid, urgent boolean, held boolean, author_username text, visitor boolean, contact_email text)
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
         f.profile_id, public.serious_reason(f.reason), village and m.held_at is not null, a.username,
         f.reporter_id is null, case when village then v.email end
  from public.flags f
  left join public.chat_messages m on m.id = f.message_id
  left join public.visitor_reports v on v.flag_id = f.id
  cross join lateral (select x.act, (x.act or m.removed_at is null) and (m.held_at is null or village) as reads from (select public.may_close_flag(f) as act) x) ok
  left join public.profiles r on r.id = f.reporter_id and ok.act
  left join public.drafts d on d.id = f.draft_id
  left join public.questions q on q.id = f.question_id
  left join public.tier_placements t on t.id = f.tier_placement_id
  left join public.communities c on c.id = f.community_id
  left join public.player_sheets s on s.id = f.sheet_id
  left join public.profiles a on a.id = public.flag_about(f)
  where f.status = 'open' and public.may_know_flag(f)
  order by public.serious_reason(f.reason) desc, (f.reporter_id is null), f.created_at desc
  limit 200;
end $$;
revoke execute on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

-- 6. Kept no longer than needed --------------------------------------------------------------------------------------------
create or replace function public.forget_visitors() returns void
language sql security definer set search_path = public as $$
  delete from public.visitor_reports v using public.flags f
  where f.id = v.flag_id and f.status <> 'open' and coalesce(f.handled_at, f.created_at) < now() - interval '14 days';
  delete from public.write_log w
  where w.kind in ('visitor_report_device', 'visitor_report_address', 'concern_device', 'concern_address', 'concern_blur_by') and w.at < now() - interval '1 day';
$$;
revoke execute on function public.forget_visitors() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $c$ select cron.schedule('village-forget-visitors', '47 4 * * *', 'select public.forget_visitors()') $c$;
  end if;
end $$;

commit;

-- Readout (every column should say true; the last one is false where there's no pg_cron) ------
select
  (select not attnotnull from pg_attribute where attrelid = 'public.flags'::regclass and attname = 'reporter_id')
    and (select with_check like '%reporter_id = %uid()%' from pg_policies where schemaname = 'public' and tablename = 'flags' and policyname = 'report things') as villagers_still_sign_theirs,
  (select relrowsecurity from pg_class where oid = 'public.visitor_reports'::regclass)
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'visitor_reports')
    and not exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p where has_table_privilege(r, 'public.visitor_reports', p)) as what_they_left_is_private,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.send_visitor_report(bigint, text, text, text, uuid, text, boolean)', 'execute'))
    and coalesce((select has_function_privilege(r.oid, 'public.send_visitor_report(bigint, text, text, text, uuid, text, boolean)', 'execute') from pg_roles r where r.rolname = 'service_role'), true) as only_the_server_sends_it,
  pg_get_functiondef('public.report_news()'::regprocedure) like '%and new.reporter_id is not null then%'
    and pg_get_functiondef('public.hold_reported(public.flags)'::regprocedure) like '%or f.reporter_id is null or not%' as nothing_hides_on_a_strangers_word,
  has_function_privilege('authenticated', 'public.staff_reports()', 'execute') and not has_function_privilege('anon', 'public.staff_reports()', 'execute')
    and pg_get_functiondef('public.staff_reports()'::regprocedure) like '%(f.reporter_id is null), f.created_at desc%' as staff_read_them_villagers_first,
  not exists (select 1 from unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.forget_visitors()', 'execute')) as forgetting_is_private,
  (select count(*) from pg_extension where extname = 'pg_cron') > 0 as forgotten_each_night;
