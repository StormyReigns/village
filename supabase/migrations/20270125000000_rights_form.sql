-- The rights form, and what staff decided stays decided (docs/staff.md, "Concerns"). Safe to run twice.
-- Run after 20270124000000, in the SQL Editor as usual, before the site that goes with it: today's form works before and after it.
-- Running it blurs, restores, sends and deletes nothing. 20270126000000 follows once the new site is live.
--
-- The rule: when staff restore a picture it stays in sight, whoever raises it next, until staff themselves blur, remove or swap it. Every
--   new concern still reaches them. A form blurs a picture at once only when we know a person sent it: signed in, or checked by the site.
--
-- What it changes:
-- 1. concern_pictures.cleared_at: when staff last said it may show. Filled in for the ones they've restored already.
-- 2. concern_set and raise_concern: they keep it, and heed it. A few words changed inside each, as it is in the database now.
-- 3. send_rights_form: the form as the site's server sends it for a visitor, after its check. Only the server can call it.
-- 4. raise_rights_concern: the form as today's site sends it. For someone signed in it's as before. From a visitor it reaches staff, who blur it.
-- 5. Counts a day: 5 for a device or an account, 20 for an address, 200 from checked visitors and 30 blurs in all, as before. New: 3 blurs for
--    one address or account, and 50 forms from visitors nobody checked, counted apart, so they never use up the others'.
--
-- If 20270105000000_concerns.sql is ever run again, run this again after it, and then 20270126000000.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.concern_pictures') is null or to_regprocedure('public.name_key(text)') is null
     or to_regprocedure('public.concern_set(text, text, uuid, uuid, bigint, text, text, text)') is null then
    raise exception 'Run the migrations before this one first (up to 20270124000000).';
  end if;
end $$;

-- 1. When staff said it may show ----------------------------------------------------------------------------------------
alter table public.concern_pictures add column if not exists cleared_at timestamptz;
update public.concern_pictures x set cleared_at = x.changed_at
where x.cleared_at is null and x.state = 'shown'
  and (x.changed_by is not null or exists (select 1 from public.concerns c where c.ref = x.ref and c.decision = 'restore'));

-- 2. Kept and heeded -------------------------------------------------------------------------------------------------------
do $patch$
declare
  c     record;
  def   text;
  was   text;
  now   text;
  times int;
begin
  for c in select * from (values
    (1, 'public.concern_set(text, text, uuid, uuid, bigint, text, text, text)',
$a$set state = p_state, changed_at = now(), changed_by = by_who where ref = p_ref;$a$,
$b$set state = p_state, changed_at = now(), changed_by = by_who,
    -- Only staff clear a picture, and only staff take that back.
    cleared_at = case when by_who is null then cleared_at when p_state = 'shown' then now() end where ref = p_ref;$b$),
    (2, 'public.raise_concern(text, uuid, bigint, text)', $a$  if now_state = 'shown' then$a$,
$b$  -- Staff restored it: it stays, and they've been told.
  if now_state = 'shown' and not exists (select 1 from public.concern_pictures x where x.ref = t.ref and x.cleared_at is not null) then$b$)
  ) as v (n, fn, was, now) order by n loop
    -- Line endings don't count, so it doesn't matter how it was pasted.
    def := replace(pg_get_functiondef(c.fn::regprocedure), E'\r', '');
    was := replace(c.was, E'\r', ''); now := replace(c.now, E'\r', '');
    -- Already changed (this ran before).
    continue when strpos(def, now) > 0;
    times := (length(def) - length(replace(def, was, ''))) / length(was);
    if times <> 1 then
      raise exception 'Change % to % didn''t find its lines (found %, not 1). Nothing was changed.', c.n, c.fn, times;
    end if;
    execute replace(def, was, now);
  end loop;
end $patch$;

-- An address on the internet as a number that means nothing outside this database, as concern_address() makes it. Empty when it isn't one.
create or replace function public.concern_address_of(p_address text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare a inet;
begin
  a := nullif(btrim(left(p_address, 100)), '')::inet;
  if a is null then return null; end if;
  if family(a) = 6 then a := network(set_masklen(a, 64)); end if;  -- one home or phone has a whole range of these
  return md5((select salt::text from public.concern_salt) || a::text)::uuid;
exception when others then
  raise warning 'A visitor''s address couldn''t be read: %', sqlerrm;
  return null;
end $$;

-- 3. The form ----------------------------------------------------------------------------------------------------------------
-- The one place a form is checked, counted and kept. p_known: a person sent it, so it may blur the picture. Internal.
create or replace function public.keep_rights_form(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid,
  p_ref text, p_card uuid, p_message bigint, me uuid, addr uuid, p_known boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;

-- For the site's own server, which has looked at the visitor's check and knows their address. p_checked: false when it couldn't be looked at.
create or replace function public.send_rights_form(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid,
  p_ref text, p_card uuid, p_message bigint, p_address text, p_checked boolean) returns jsonb
language sql security definer set search_path = public as $$
  select public.keep_rights_form(p_name, p_email, p_work, p_place, p_statement, p_device, p_ref, p_card, p_message,
    null, public.concern_address_of(p_address), coalesce(p_checked, false))
$$;

-- 4. As today's site sends it. Who may call it doesn't change here.
create or replace function public.raise_rights_concern(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid,
  p_ref text default null, p_card uuid default null, p_message bigint default null) returns jsonb
language sql security definer set search_path = public as $$
  select public.keep_rights_form(p_name, p_email, p_work, p_place, p_statement, p_device, p_ref, p_card, p_message,
    auth.uid(), case when auth.uid() is null then public.concern_address() end, auth.uid() is not null)
$$;

-- 5. Who may call what -----------------------------------------------------------------------------------------------------
revoke execute on function public.concern_address_of(text) from public, anon, authenticated;
revoke execute on function public.keep_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, uuid, uuid, boolean) from public, anon, authenticated;
revoke execute on function public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.keep_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, uuid, uuid, boolean) from service_role;
    grant execute on function public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean) to service_role;
  end if;
end $$;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------------
select
  pg_get_functiondef('public.concern_set(text, text, uuid, uuid, bigint, text, text, text)'::regprocedure) like '%cleared_at = case%'
    and pg_get_functiondef('public.raise_concern(text, uuid, bigint, text)'::regprocedure) like '%x.cleared_at is not null%'                as restored_stays_restored,
  not exists (select 1 from public.concern_pictures where cleared_at is null and state = 'shown' and changed_by is not null)
    and not exists (select 1 from public.concern_pictures where cleared_at is not null and state <> 'shown')                                as earlier_ones_too,
  not has_function_privilege('anon', 'public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean)', 'execute')
    and not has_function_privilege('authenticated', 'public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean)', 'execute')
    and coalesce((select has_function_privilege(r.oid, 'public.send_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, text, boolean)', 'execute') from pg_roles r where r.rolname = 'service_role'), true) as only_the_server_sends_it,
  (select bool_and(not has_function_privilege(who, f, 'execute')) from unnest(array['anon', 'authenticated']) who,
     unnest(array['public.concern_address_of(text)', 'public.keep_rights_form(text, text, text, text, text, uuid, text, uuid, bigint, uuid, uuid, boolean)']) f) as inner_parts_are_private,
  has_function_privilege('authenticated', 'public.raise_rights_concern(text, text, text, text, text, uuid, text, uuid, bigint)', 'execute')  as signed_in_as_before;
