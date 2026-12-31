-- One name each (docs/staff.md, "Names"). Safe to run twice.
-- Run after 20270123000000, in the SQL Editor as usual, before the site that goes with it: today's site and signing up work before and after it.
-- Running it renames nobody.
--
-- The rule: a villager's name is theirs. Nobody else can take it, or one that only looks different: other letters of the same shape, other
--   capitals, accents, spaces or signs. A name for the people who run the village stays theirs, alone or beside a word like "Admin".
--
-- What it changes:
-- 1. name_key(name): the name as it looks, for comparing: "Lena", "LENA" and "L é n a" are one.
-- 2. Two indexes over it, so looking a name up stays fast. Nothing is added to the profiles themselves.
-- 3. staff_like_name: compares names as they look. "Matthew" is fine where someone on the team is Matt; "Matt Admin" isn't.
-- 4. profile_names_check: a new name has a letter or a number in it, and isn't someone else's name or username. A new username isn't someone
--    else's name. Names people have now stay until they change them.
-- 5. handle_new_user: someone new whose name is taken gets the next free number ("Alex 2"). A name never stops anyone from joining: if
--    anything goes wrong with it they join as their username, as someone without a name does.
--
-- If 20261230200000_account_checks.sql or 20270101000000_mod_team.sql is ever run again, run this again after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.tidy_name(text)') is null or to_regprocedure('public.runs_village(uuid)') is null
     or to_regprocedure('public.is_seed(uuid)') is null or to_regclass('public.mod_log') is null
     or to_regprocedure('public.undo_batch(uuid, text)') is null then
    raise exception 'Run the migrations before this one first (up to 20270123000000).';
  end if;
end $$;

-- 1. A name as it looks -------------------------------------------------------------------------------------------------
-- Wide, bold and circled letters become plain ones; accents, spaces, signs and emoji go; letters of other alphabets that look like ours
-- become ours. What's left of any other alphabet stays as it is. Empty when there's no letter or number.
-- Everyone may run it: saving a profile does, for the indexes below. It reads nothing.
create or replace function public.name_key(t text) returns text
language sql immutable parallel safe set search_path = public as $$
  select regexp_replace(
    translate(
      replace(replace(replace(
        normalize(regexp_replace(normalize(lower(normalize(left(coalesce(t, ''), 200), NFKC)), NFKD), '[\u0300-\u036F]', '', 'g'), NFKC),
        'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
      -- Cyrillic, Greek, Armenian, then Latin's own small capitals and variants. A letter and its capital go to the same one.
      'авекмнорстухіјѕԁԛԝһӏ' || 'АВЕКМНОРСТУХІЈЅԀԚԜҺӀ' || 'αβεζηικμνορτυχωϲϳς' || 'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧΩ' || 'օս' ||
      'ıłøđħŧɑɡɩƒ' || 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ',
      'abekmhopctyxijsdqwhl' || 'abekmhopctyxijsdqwhl' || 'abezhikmnoptyxwcjσ' || 'abezhikmnoptyxw' || 'ou' ||
      'ilodhtagif' || 'abcdefghijklmnoprstuvwyz'),
    '[\u0001-\u002F\u003A-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u02B9-\u036F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2000-\u2BFF\u2E00-\u2E7F\u3000-\u3004\u3008-\u3020\u3030\u303D\u30FB\u3164\uFE00-\uFE0F\uFEFF\uFFF0-\uFFFF\U0001F000-\U0001FAFF\U000E0000-\U000E0FFF]',
    '', 'g')
$$;

-- 2. Looking one up -----------------------------------------------------------------------------------------------------
-- Dropped first, so running this again after name_key changed never leaves an index made with the old one.
drop index if exists public.profiles_name_key_idx;
drop index if exists public.profiles_username_key_idx;
create index profiles_name_key_idx on public.profiles (public.name_key(display_name));
create index profiles_username_key_idx on public.profiles (public.name_key(username));
analyze public.profiles;  -- so they're used from the first look

-- Whether somebody else goes by this. p_usernames: their usernames too. Made-up villagers only staff can see don't count.
create or replace function public.name_taken(t text, who uuid, p_usernames boolean default true) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare k text := public.name_key(t);
begin
  return k <> '' and (
    exists (select 1 from public.profiles p where public.name_key(p.display_name) = k and p.id is distinct from who and not public.is_seed(p.id))
    or (p_usernames and exists (select 1 from public.profiles p where public.name_key(p.username) = k and p.id is distinct from who and not public.is_seed(p.id))));
end $$;
revoke execute on function public.name_taken(text, uuid, boolean) from public, anon, authenticated;

-- 3. The people who run the village --------------------------------------------------------------------------------------
-- As in 20270101000000_mod_team.sql, by how it looks: here l, i and 1 are one letter too, and o and 0. A number at the end of a staff
-- word doesn't make it another ("Moderator 2"). It does for a person's name: "Matt 2" isn't Matt.
create or replace function public.staff_like_name(t text, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with a as (select public.name_key(t) as whole),
  k as (select translate(whole, 'l10', 'iio') as key, translate(regexp_replace(whole, '[0-9]+$', ''), 'l10', 'iio') as base from a),
  words as (select '(village|staff|team|mod|mods|moderator|moderators|archmod|archmods|admin|admins|administrator|official|support|founder|bot|system)+' as w)
  select k.key <> '' and (
    k.base ~ translate('^(the)?village(s)?(staff|team|mod|mods|moderator|moderators|admin|admins|official|support|founder|bot)?$', 'l', 'i')
    or k.base ~ translate('^(staff|mod|mods|moderator|moderators|admin|admins|administrator|founder|official|support|system)$', 'l', 'i')
    or k.base ~ '(mods|moderators|archmod|archmoderator)$'
    or exists (
      select 1 from public.profiles p cross join lateral (values (p.display_name), (p.username)) as v (n)
      cross join lateral (select translate(public.name_key(v.n), 'l10', 'iio') as name) as s
      where p.id is distinct from who and s.name <> '' and (p.is_founder or p.id in (select m.profile_id from public.moderators m where m.game_id is null))
        and (k.key = s.name
          or exists (select 1 from (values (k.key), (k.base)) as x (o) where
               (starts_with(x.o, s.name) and substr(x.o, char_length(s.name) + 1) ~ ('^' || translate(words.w, 'l', 'i') || '$'))
            or (right(x.o, char_length(s.name)) = s.name and left(x.o, -char_length(s.name)) ~ ('^' || translate(words.w, 'l', 'i') || '$'))))))
  from k, words
$$;
revoke execute on function public.staff_like_name(text, uuid) from public, anon, authenticated;

-- 4. Changing a name ----------------------------------------------------------------------------------------------------
create or replace function public.profile_names_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;  -- signing up (handle_new_user picks the name) and the SQL Editor
  if new.display_name is distinct from old.display_name then
    new.display_name := public.tidy_name(new.display_name);
    if new.display_name is null or char_length(new.display_name) > 40 then
      raise exception 'Your name needs 1 to 40 characters.' using errcode = 'P0001';
    end if;
  end if;
  if (new.display_name, new.username) is not distinct from (old.display_name, old.username) then return new; end if;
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
  if not public.count_write('name', me, 10, interval '7 days') then
    raise exception 'Slow down a little: 10 name changes a week at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.profile_names_check() from public, anon, authenticated;

-- 5. Someone new ----------------------------------------------------------------------------------------------------------
-- The name they come with, or it with the next free number. None if it's a staff word, has no letter or number, or 2 to 999 are all taken.
create or replace function public.first_name_free(t text, who uuid) returns text
language plpgsql security definer set search_path = public as $$
declare nm text := btrim(left(public.tidy_name(t), 40)); tried text := nm;
begin
  if nm is null or public.name_key(nm) = '' then return null; end if;
  -- A staff word is one whatever its number, so none would do.
  if public.staff_like_name(nm || ' 7777777', who) then return null; end if;
  perform pg_advisory_xact_lock(hashtext('profile_names'));
  for n in 2..1000 loop
    if not public.name_taken(tried, who) and not public.staff_like_name(tried, who) then return tried; end if;
    tried := btrim(left(nm, 36)) || ' ' || n;
  end loop;
  raise warning 'No free name for a new villager after 998 numbers.';
  return null;
end $$;
revoke execute on function public.first_name_free(text, uuid) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  nm     text;
  pic    text := new.raw_user_meta_data ->> 'avatar_url';
  handle text := 'villager_' || substr(replace(new.id::text, '-', ''), 1, 8);
begin
  begin
    nm := public.first_name_free(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), new.id);
  exception when others then
    raise warning 'A new villager''s name was left out: %', sqlerrm;
    nm := null;
  end;
  -- Somebody may have picked this very username.
  while exists (select 1 from public.profiles p where p.username = handle) loop
    handle := 'villager_' || substr(md5(gen_random_uuid()::text), 1, 15);
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id, handle, nm,
    case when char_length(pic) <= 300 and pic ~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/_.?=&-]+$' then pic end
  );
  return new;
end $$;

commit;

-- Which names clash now, by account only. To see them, select these lines without the dashes and run them alone:
--   select p.id, md5(public.name_key(p.display_name)) as same_name from public.profiles p
--   where public.name_taken(p.display_name, p.id) and not public.is_seed(p.id) order by 2, 1;

-- Readout (every column should say true, but the last: how many villagers have a name someone else goes by too) ---------------------
select
  public.name_key('Ｌéna ') = 'lena' and public.name_key('M' || U&'\0430' || 'tt.') = 'matt' and public.name_key('🌸') = ''                 as names_compare_as_they_look,
  public.staff_like_name('Village Staff', gen_random_uuid()) and not public.staff_like_name('Quill Feather', gen_random_uuid())                 as staff_names_are_kept,
  (select count(*) = 2 from pg_indexes where schemaname = 'public' and indexname in ('profiles_name_key_idx', 'profiles_username_key_idx'))   as looked_up_fast,
  has_function_privilege('authenticated', 'public.name_key(text)', 'execute')                                                                as profiles_can_be_saved,
  not has_function_privilege('authenticated', 'public.name_taken(text, uuid, boolean)', 'execute')
    and not has_function_privilege('authenticated', 'public.first_name_free(text, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.staff_like_name(text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.name_taken(text, uuid, boolean)', 'execute')                                              as inner_parts_are_private,
  exists (select 1 from pg_trigger where tgname = 'profile_names_check' and tgrelid = 'public.profiles'::regclass)
    and exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass)                         as checked_on_both_ways_in,
  (select count(*) from public.profiles p where public.name_taken(p.display_name, p.id) and not public.is_seed(p.id))                        as names_that_clash_now;
