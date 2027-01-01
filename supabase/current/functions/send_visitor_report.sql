-- Last changed by 20270131000000_visitor_reports.sql
CREATE OR REPLACE FUNCTION public.send_visitor_report(p_message bigint, p_reason text, p_note text, p_email text, p_device uuid, p_address text, p_checked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
