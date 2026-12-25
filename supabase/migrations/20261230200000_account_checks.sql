-- New accounts, names and picture links (review 2026-12-24, findings 2.1, 2.2 and 2.3). Safe to run twice.
-- Run after 20261230100000_mutes.sql, in the SQL Editor as usual. The site works before and after it.
--
-- THEN ONE SWITCH, or the first part does nothing: Supabase dashboard > Authentication > Hooks > Before User Created >
-- Postgres function > public.only_discord_signups. Email links keep working for people who already have an account.
--
--   only_discord_signups  refuses a new account that doesn't come from Discord. The site already only offers Discord,
--                         but anyone could ask Supabase for one directly.
--   names                 1 to 40 characters, no hidden characters, not a name that passes for staff, 10 changes a week.
--   picture links         a new account keeps its picture only when it's Discord's.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.stop_if_muted(text)') is null then
    raise exception 'Run 20261230100000_mutes.sql and everything before it first.';
  end if;
end $$;

-- 1. Only Discord makes new accounts ---------------------------------------------------------------------------------------
create or replace function public.only_discord_signups(event jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when event -> 'user' -> 'app_metadata' ->> 'provider' = 'discord' then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object('http_code', 403,
      'message', 'New villagers join with Discord. Email links are for villagers who already have an account.')) end
$$;
revoke execute on function public.only_discord_signups(jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.only_discord_signups(jsonb) to supabase_auth_admin;
  end if;
end $$;

-- 2. Names --------------------------------------------------------------------------------------------------------------------
-- Tidied: control and invisible characters out (they hide or reverse text), spaces single. Null when nothing's left.
create or replace function public.tidy_name(t text) returns text
language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(regexp_replace(left(t, 1000),
    '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]', ' ', 'g'), '\s+', ' ', 'g')), '')
$$;

-- Whether a name passes for the people who run the village: a staff word, or the name of the Founder or a Village-wide moderator.
create or replace function public.staff_like_name(t text, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with k as (select regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]', '', 'g') as key)
  select k.key <> '' and (
    k.key ~ '^(the)?village(s)?(staff|team|mod|mods|moderator|moderators|admin|admins|official|support|founder|bot)?$'
    or k.key ~ '^(staff|mod|mods|moderator|moderators|admin|admins|administrator|founder|official|support|system)$'
    or exists (select 1 from public.profiles p where p.id <> who and public.runs_village(p.id)
               and k.key in (regexp_replace(lower(coalesce(p.display_name, '')), '[^a-z0-9]', '', 'g'),
                             regexp_replace(p.username, '[^a-z0-9]', '', 'g'))))
  from k
$$;
revoke execute on function public.tidy_name(text) from public, anon, authenticated;
revoke execute on function public.staff_like_name(text, uuid) from public, anon, authenticated;

create or replace function public.profile_names_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- signing up (handle_new_user tidies it) and the SQL Editor
  if (new.display_name, new.username) is not distinct from (old.display_name, old.username) then return new; end if;
  if new.display_name is distinct from old.display_name then
    new.display_name := public.tidy_name(new.display_name);
    if new.display_name is null or char_length(new.display_name) > 40 then
      raise exception 'Your name needs 1 to 40 characters.' using errcode = 'P0001';
    end if;
  end if;
  if not public.runs_village(me) and (
       (new.display_name is distinct from old.display_name and public.staff_like_name(new.display_name, me))
    or (new.username is distinct from old.username and public.staff_like_name(new.username, me))) then
    raise exception 'That name could pass for the people who run the village. Try another.' using errcode = 'P0001';
  end if;
  if not public.count_write('name', me, 10, interval '7 days') then
    raise exception 'Slow down a little: 10 name changes a week at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.profile_names_check() from public, anon, authenticated;
drop trigger if exists profile_names_check on public.profiles;
create trigger profile_names_check before update of display_name, username on public.profiles
  for each row execute function public.profile_names_check();

-- 3. A new account's name and picture ------------------------------------------------------------------------------------------
-- As in 20261021000000_workshop_live.sql, tidied. A name that isn't allowed is left out (they show as their username).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  nm  text := btrim(left(public.tidy_name(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), 40));
  pic text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    'villager_' || substr(replace(new.id::text, '-', ''), 1, 8),
    case when not public.staff_like_name(nm, new.id) then nm end,
    case when char_length(pic) <= 300 and pic ~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/_.?=&-]+$' then pic end
  );
  return new;
end $$;

-- 4. Readout (every column should say true) ----------------------------------------------------------------------------------
select
  public.only_discord_signups('{"user":{"app_metadata":{"provider":"email"}}}') ? 'error'
    and public.only_discord_signups('{"user":{"app_metadata":{"provider":"discord"}}}') = '{}'::jsonb   as only_discord_joins,
  exists (select 1 from pg_trigger where tgname = 'profile_names_check' and tgrelid = 'public.profiles'::regclass) as names_are_checked,
  public.staff_like_name('Village Staff', gen_random_uuid()) and not public.staff_like_name('Lena', gen_random_uuid()) as staff_names_are_kept,
  not has_function_privilege('authenticated', 'public.only_discord_signups(jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.staff_like_name(text, uuid)', 'execute')             as inner_parts_are_private;
