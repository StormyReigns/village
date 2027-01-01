-- Trouble reaches the staff (Build 88; docs/errors.md, and docs/staff.md, "Serious reports"). Safe to run twice.
-- Run after 20270128000000_serious_reports.sql (20270129 to 20270131 change nothing here, before or after), in the SQL Editor as usual, before or after the site that goes
-- with it: without this, errors go to Discord as they do now and nothing is kept. Running it changes, sends and deletes nothing.
--
-- What it adds:
-- 1. trouble (new table): errors on the live site, one row each however often it happens. What's kept is what may go to Discord: cut down by the
--    site's server before it gets here. Kept 14 days from the last time; 100 from browsers and 100 from the server at most.
-- 2. keep_trouble (the site's server only): writes one down, and answers whether to tell Discord: the same one once in 10 minutes, 30 messages an hour,
--    of which browsers use 20 at most. One count for all the server's copies.
-- 3. staff_trouble: the list, for the ArchMods and the Admin only.
-- 4. serious_calls (new table), claim_serious and serious_told (the site's server only): which serious reports Discord was told of, so each is told
--    once, and one that couldn't be sent is tried again. They give a number and a reason: never words, names or pictures.
-- 5. tidy_trouble (the site's server only, once a day): takes out what's older than 14 days.
-- Nobody reads or writes either table directly, signed in or not. No other table, rule or function changes.

begin;

do $$
begin
  if to_regprocedure('public.serious_reason(text)') is null or to_regprocedure('public.flag_about(public.flags)') is null then
    raise exception 'Run 20270128000000_serious_reports.sql first.';
  end if;
end $$;

-- 1. The tables -------------------------------------------------------------------------------------------------------------
create table if not exists public.trouble (
  id       bigint generated always as identity primary key,
  browser  boolean not null,                       -- in somebody's browser, or on the server
  same     text not null,                          -- what makes two of them the same one
  name     text not null check (char_length(name) between 1 and 40),
  line     text not null check (char_length(line) <= 300),
  stack    text not null check (char_length(stack) <= 600),
  path     text not null check (char_length(path) <= 120),
  build    text not null check (char_length(build) <= 40),
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  times    integer not null default 1,
  told     timestamptz[] not null default '{}',    -- when Discord was told, in the last hour
  held     integer not null default 0,             -- how many since then it wasn't told of
  unique (browser, same)
);
create table if not exists public.serious_calls (
  flag_id    bigint primary key references public.flags (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  told_at    timestamptz
);
alter table public.trouble enable row level security;
alter table public.serious_calls enable row level security;
revoke all on public.trouble, public.serious_calls from public, anon, authenticated;

-- 2. An error, from the site's server ----------------------------------------------------------------------------------------
-- Null: don't tell Discord. A number: tell it, and how many like it there were since it was last told.
create or replace function public.keep_trouble(p_browser boolean, p_same text, p_name text, p_line text, p_stack text, p_path text, p_build text, p_times integer default 1)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  k text := md5(coalesce(p_same, ''));
  n integer := least(greatest(coalesce(p_times, 1), 1), 1000);
  t public.trouble%rowtype;
  hour timestamptz := now() - interval '1 hour';
  sent integer; from_browsers integer;
begin
  if p_browser is null or coalesce(p_name, '') = '' then return null; end if;
  perform pg_advisory_xact_lock(hashtext('public.trouble'));  -- one at a time, so the counts are right
  select * into t from public.trouble x where x.browser = p_browser and x.same = k;
  if t.id is null then
    -- New ones: 20 an hour from browsers (anyone can make them up), 60 from the server. Past that they aren't kept or told.
    if (select count(*) from public.trouble x where x.browser = p_browser and x.first_at > hour) >= (case when p_browser then 20 else 60 end) then return null; end if;
    -- Full: the one that's been quiet longest makes room, never for the other side.
    delete from public.trouble x where x.id in (select y.id from public.trouble y where y.browser = p_browser order by y.last_at desc, y.id desc offset 99);
    insert into public.trouble (browser, same, name, line, stack, path, build, times)
    values (p_browser, k, left(p_name, 40), left(coalesce(p_line, ''), 300), left(coalesce(p_stack, ''), 600), left(coalesce(p_path, ''), 120), left(coalesce(p_build, ''), 40), n)
    returning * into t;
  else
    update public.trouble x set times = least(x.times::bigint + n, 1000000), last_at = now(), line = left(coalesce(p_line, ''), 300),
      stack = left(coalesce(p_stack, ''), 600), path = left(coalesce(p_path, ''), 120), build = left(coalesce(p_build, ''), 40)
    where x.id = t.id;
  end if;

  select count(*), count(*) filter (where x.browser) into sent, from_browsers from public.trouble x, unnest(x.told) w where w > hour;
  if sent >= 30 or (p_browser and from_browsers >= 20) or exists (select 1 from unnest(t.told) w where w > now() - interval '10 minutes') then
    update public.trouble x set held = least(x.held::bigint + n, 1000000) where x.id = t.id;
    return null;
  end if;
  update public.trouble x set held = 0, told = array(select w from unnest(x.told) w where w > hour) || now() where x.id = t.id;
  return t.held + n - 1;
end $$;

-- 3. The list, for whoever runs the village -----------------------------------------------------------------------------------
create or replace function public.staff_trouble()
returns table (id bigint, browser boolean, name text, line text, stack text, path text, build text, first_at timestamptz, last_at timestamptz, times integer)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'This list is for the ArchMods and the Admin.' using errcode = 'P0001';
  end if;
  return query select t.id, t.browser, t.name, t.line, t.stack, t.path, t.build, t.first_at, t.last_at, t.times
    from public.trouble t where t.last_at > now() - interval '14 days' order by t.last_at desc, t.id desc limit 200;  -- all there can be: 100 of each side
end $$;

-- 4. Serious reports nobody was called about ----------------------------------------------------------------------------------
-- Takes them for five minutes: whoever asks next gets only what wasn't sent by then. 20 an hour at most; the rest wait for the next time.
-- One about the Admin isn't given: the channel is the Admin's own, and nobody is told of a report about themselves. ArchMods have theirs in the inbox.
create or replace function public.claim_serious()
returns table (flag_id bigint, reason text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('public.serious_calls'));
  if (select count(distinct c.told_at) from public.serious_calls c where c.told_at > now() - interval '1 hour') >= 20 then return; end if;
  return query
  with due as (
    select f.id, f.reason from public.flags f left join public.serious_calls c on c.flag_id = f.id
    where f.status = 'open' and public.serious_reason(f.reason) and c.told_at is null
      and (c.flag_id is null or c.claimed_at < now() - interval '5 minutes')
      and not exists (select 1 from public.profiles p where p.id = public.flag_about(f) and p.is_founder)
    order by f.id limit 200
  ), mine as (
    insert into public.serious_calls as s (flag_id) select d.id from due d
    on conflict (flag_id) do update set claimed_at = now() returning s.flag_id
  ) select d.id, d.reason from due d join mine m on m.flag_id = d.id order by d.id;
end $$;

create or replace function public.serious_told(p_ids bigint[]) returns void
language sql security definer set search_path = public as $$
  update public.serious_calls set told_at = now() where flag_id = any (p_ids) and told_at is null;
$$;

-- 5. Once a day ---------------------------------------------------------------------------------------------------------------
create or replace function public.tidy_trouble() returns void
language sql security definer set search_path = public as $$
  delete from public.trouble where last_at < now() - interval '14 days';
$$;

revoke execute on function public.keep_trouble(boolean, text, text, text, text, text, text, integer), public.claim_serious(), public.serious_told(bigint[]),
  public.tidy_trouble(), public.staff_trouble() from public, anon, authenticated;
grant execute on function public.staff_trouble() to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on public.trouble, public.serious_calls from service_role;  -- the server has the functions, and nothing more
    revoke execute on function public.staff_trouble() from service_role;
    grant execute on function public.keep_trouble(boolean, text, text, text, text, text, text, integer), public.claim_serious(), public.serious_told(bigint[]),
      public.tidy_trouble() to service_role;
  end if;
end $$;

commit;

-- Readout (every column should say true) ----------------------------------------------------------------------------------------
select
  (select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('public.trouble'::regclass, 'public.serious_calls'::regclass))
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('trouble', 'serious_calls'))                as tables_are_closed,
  (select bool_and(not has_table_privilege(who, t, p)) from unnest(array['anon', 'authenticated']) who, unnest(array['public.trouble', 'public.serious_calls']) t,
     unnest(array['select', 'insert', 'update', 'delete']) p)                                                                          as nobody_touches_them,
  (select bool_and(not has_function_privilege(who, f, 'execute')) from unnest(array['anon', 'authenticated']) who,
     unnest(array['public.keep_trouble(boolean, text, text, text, text, text, text, integer)', 'public.claim_serious()', 'public.serious_told(bigint[])', 'public.tidy_trouble()']) f) as only_the_server_writes,
  coalesce((select bool_and(has_function_privilege(r.oid, f, 'execute')) from pg_roles r,
     unnest(array['public.keep_trouble(boolean, text, text, text, text, text, text, integer)', 'public.claim_serious()', 'public.serious_told(bigint[])', 'public.tidy_trouble()']) f where r.rolname = 'service_role'), false) as the_server_can,
  not has_function_privilege('anon', 'public.staff_trouble()', 'execute') and has_function_privilege('authenticated', 'public.staff_trouble()', 'execute') as the_list_asks_who;
