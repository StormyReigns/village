-- Last changed by 20270125000000_rights_form.sql
CREATE OR REPLACE FUNCTION public.keep_rights_form(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid, p_ref text, p_card uuid, p_message bigint, me uuid, addr uuid, p_known boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t record; c public.concerns%rowtype; x public.concern_pictures%rowtype; device uuid; blurred boolean := false;
  everyone constant uuid := '00000000-0000-0000-0000-000000000000';
  v_name text := btrim(coalesce(p_name, '')); mail text := btrim(coalesce(p_email, '')); v_work text := btrim(coalesce(p_work, ''));
  spot text := btrim(coalesce(p_place, '')); words text := btrim(coalesce(p_statement, ''));
begin
  if char_length(v_name) not between 2 and 120 then raise exception 'Add your name, 2 to 120 characters.' using errcode = 'P0001'; end if;
  if char_length(mail) > 200 or mail !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$' then raise exception 'Add an email address we can answer.' using errcode = 'P0001'; end if;
  if char_length(v_work) not between 3 and 1000 then raise exception 'Say which work is yours, 3 to 1000 characters.' using errcode = 'P0001'; end if;
  if char_length(spot) > 1000 or (p_ref is null and p_card is null and char_length(spot) < 3) then
    raise exception 'Say where it shows on Village, 3 to 1000 characters.' using errcode = 'P0001';
  end if;
  if char_length(words) not between 3 and 3000 then raise exception 'Tick the statement that the work is yours.' using errcode = 'P0001'; end if;
  if p_ref is not null or p_card is not null then t := public.concern_target(p_ref, p_card, p_message);
  else select null::text as ref, null::uuid as card, null::bigint as msg, null::text as game, null::uuid as owner into t; end if;

  perform pg_advisory_xact_lock(hashtext('concern_form'));  -- one form at a time, so the counts below hold
  delete from public.write_log w where w.kind in ('concern_device', 'concern_address', 'concern_blur_by') and w.at < now() - interval '1 day';
  if me is not null then
    if not public.count_write('concern_form', me, 5, interval '1 day') then
      raise exception 'You''ve sent 5 forms today. One form can list several places, or send more tomorrow.' using errcode = 'P0001';
    end if;
  else
    if p_device is null then raise exception 'Reload the page and try again.' using errcode = 'P0001'; end if;
    device := md5((select salt::text from public.concern_salt) || p_device::text)::uuid;
    if not public.count_write('concern_device', device, 5, interval '1 day')
       or (addr is not null and not public.count_write('concern_address', addr, 20, interval '1 day')) then
      raise exception 'You''ve sent 5 forms today. One form can list several places, or send more tomorrow.' using errcode = 'P0001';
    end if;
    if not public.count_write(case when p_known then 'concern_visitors' else 'concern_unchecked' end, everyone, case when p_known then 200 else 50 end, interval '1 day') then
      raise exception 'The form is very busy today. Sign in to send it now, or try again tomorrow.' using errcode = 'P0001';
    end if;
  end if;

  if t.ref is not null then
    insert into public.concern_pictures (ref, game_id, owner) values (t.ref, t.game, t.owner) on conflict do nothing;
    select * into x from public.concern_pictures where ref = t.ref for update;
  end if;
  insert into public.concerns (kind, ref, card_id, message_id, game_id, reporter_id, contact_name, contact_email, work, place, statement)
  values ('form', t.ref, t.card, t.msg, t.game, me, v_name, mail, v_work, nullif(spot, ''), words) returning * into c;
  perform public.concern_log(null, 'concern_form', t.game, t.owner, t.msg, t.ref, case when t.ref is null and t.card is null then left(spot, 200) else public.concern_where(t.card, t.msg, t.game) end);
  perform public.concern_tell_staff(c, t.owner);
  blurred := coalesce(x.state <> 'shown', false);
  -- One staff restored stays. Theirs first, then everyone's, so what one sender may not blur uses up nobody else's.
  if p_known and x.state = 'shown' and x.cleared_at is null
     and public.count_write('concern_blur_by', coalesce(me, addr, device), 3, interval '1 day')
     and public.count_write('concern_form_blur', everyone, 30, interval '1 day') then
    perform public.concern_set(t.ref, 'blurred', null, t.card, t.msg, 'concern_blurred', 'a rights holder sent the full form');
    blurred := true;
  end if;
  return jsonb_build_object('id', c.id, 'blurred', blurred);
end $function$;
