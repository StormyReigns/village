-- Limits staff can change (Matt, 2026-12-28; docs/staff.md, "Settings"). Safe to run twice: amounts already set are kept.
-- Run after 20270103000000_batch_order.sql, in the SQL Editor as usual, BEFORE the site that goes with it is pushed.
-- The site as it is keeps working after this.
-- If an older migration that has one of the functions in part 4 is ever run again, run this one again after it.
--
-- Until now every "10 videos an hour" was a number inside a function. Now the numbers are settings:
--   limit_kinds     what can be limited, and its normal amount for each role. Written by migrations only.
--   limit_settings  what staff changed: for the whole village (no game), or for one game.
--   Which one counts: the game's own amount, else the village's, else the normal one.
--   A game with an amount of its own for something counts only what's done in that game; everywhere else counts the rest together.
--   Roles: new (a new account), villager, starter (moderates a game they started), mod (a game mod), archmod, admin. In something that
--   isn't about one game, a mod or starter of any game counts as one.
-- An amount is a number, 0 (switched off), or empty (no limit). Only mods, ArchMods and the Admin can have no limit: anyone can make an
-- account or start a game, so the rest always keep a number, 1000 at most (CLAUDE.md, safety rule 5).
-- ArchMods and the Admin change them (set_limit); only the Admin changes the Admin's own. Each change is a line in the mod log.
--
-- What changes on the day it's run: nothing, except that ArchMods and the Admin have no limit on adding videos (it was 10 an hour), and
-- the Admin counts as ArchMods do where only a Village-wide moderator's row did. Reports, and the caps on small things nobody
-- sees (edits, follows, saves), stay fixed: reporting must never be switched off.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.mod_log') is null or to_regprocedure('public.runs_village(uuid)') is null or to_regprocedure('public.is_new_account(uuid)') is null then
    raise exception 'Run 20270103000000_batch_order.sql and everything before it first.';
  end if;
end $$;

-- 1. The tables. Neither is read or written from the browser: staff_limits() and set_limit() are the way in. ----------------
create table if not exists public.limit_kinds (
  kind     text primary key check (kind ~ '^[a-z_]{2,30}$'),
  position int not null,
  section  text not null,
  title    text not null,                 -- on the settings screen
  one      text not null,                 -- "video", "videos", "add", "Adding videos": for what someone over the limit reads
  many     text not null,
  verb     text not null,
  doing    text not null,
  per      interval not null check (per in (interval '1 minute', interval '1 hour', interval '1 day')),
  per_game boolean not null default true, -- can a game have its own amount
  normal   jsonb not null,                -- role -> amount, null for no limit
  note     text
);
create table if not exists public.limit_settings (
  id      bigint generated always as identity primary key,
  kind    text not null references public.limit_kinds (kind),
  role    text not null check (role in ('new', 'villager', 'starter', 'mod', 'archmod', 'admin')),
  game_id text references public.games (id) on delete cascade,
  amount  int check (amount between 0 and 1000),
  set_by  uuid references public.profiles (id) on delete set null,
  set_at  timestamptz not null default now(),
  constraint limit_settings_players_keep_a_number check (amount is not null or role in ('mod', 'archmod', 'admin'))
);
create unique index if not exists limit_settings_one on public.limit_settings (kind, role, coalesce(game_id, ''));
create index if not exists limit_settings_game_fk_idx on public.limit_settings (game_id);
create index if not exists limit_settings_set_by_fk_idx on public.limit_settings (set_by);
alter table public.limit_kinds enable row level security;
alter table public.limit_settings enable row level security;
revoke all on public.limit_kinds from public, anon, authenticated;
revoke all on public.limit_settings from public, anon, authenticated;

insert into public.limit_kinds (kind, position, section, title, one, many, verb, doing, per, per_game, normal, note)
select k.kind, k.position, k.section, k.title, k.one, k.many, k.verb, k.doing, k.per::interval, k.per_game,
       jsonb_build_object('new', k.a[1], 'villager', k.a[2], 'starter', k.a[3], 'mod', k.a[4], 'archmod', k.a[5], 'admin', k.a[6]), k.note
from (values
  ('message',      10, 'Chat and forum',   'Messages a minute',     'message',       'messages',       'send',  'Sending messages',         '1 minute', true,  array[5,10,10,10,10,10],         'Posts, replies and chat. A new account counts as new here, also in a game it started.'),
  ('message_hour', 20, 'Chat and forum',   'Messages an hour',      'message',       'messages',       'send',  'Sending messages',         '1 hour',   true,  array[60,600,600,600,600,600],   null),
  ('reaction',     30, 'Chat and forum',   'Reactions a minute',    'reaction',      'reactions',      'add',   'Reacting',                 '1 minute', true,  array[30,30,30,30,30,30],        null),
  ('picture',      40, 'Chat and forum',   'Pictures a day',        'picture',       'pictures',       'add',   'Adding pictures',          '1 day',    true,  array[50,50,50,50,null,null],    'In chats, guides and maps.'),
  ('video',        50, 'Videos',           'Videos an hour',        'video',         'videos',         'add',   'Adding videos',            '1 hour',   true,  array[10,10,10,10,null,null],    'For videos, an account is new for its first 7 days.'),
  ('video_day',    60, 'Videos',           'Videos a day',          'video',         'videos',         'add',   'Adding videos',            '1 day',    true,  array[3,240,240,240,null,null],  'For videos, an account is new for its first 7 days.'),
  ('draft',        70, 'Building the apps', 'Suggestions a day',    'suggestion',    'suggestions',    'send',  'Sending suggestions',      '1 day',    true,  array[60,300,300,300,null,null], 'New entries, fixes, removals and setups.'),
  ('batch',        80, 'Building the apps', 'Pasted sheets a day',  'sheet',         'sheets',         'send',  'Sending sheets',           '1 day',    true,  array[3,3,3,3,null,null],        'Up to 200 rows each.'),
  ('start_game',   90, 'Building the apps', 'Games started a day',  'game',          'games',          'start', 'Starting a game',          '1 day',    false, array[1,1,1,1,null,null],        null),
  ('question',    100, 'Questions',        'Questions an hour',     'question',      'questions',      'ask',   'Asking questions',         '1 hour',   true,  array[10,10,10,10,10,10],        null),
  ('answer',      110, 'Questions',        'Answers an hour',       'answer',        'answers',        'send',  'Answering questions',      '1 hour',   true,  array[20,20,20,20,20,20],        null),
  ('community',   120, 'Votes and communities', 'Communities a day', 'community',    'communities',    'list',  'Listing communities',      '1 day',    true,  array[5,5,5,5,5,5],              null),
  ('vote',        130, 'Votes and communities', 'Votes an hour',    'vote',          'votes',          'cast',  'Voting',                   '1 hour',   false, array[120,120,120,120,120,120],  'For suggestions, sheets, communities, videos and posts, each counted on its own.')
) as k (kind, position, section, title, one, many, verb, doing, per, per_game, a, note)
on conflict (kind) do update set position = excluded.position, section = excluded.section, title = excluded.title, one = excluded.one, many = excluded.many,
  verb = excluded.verb, doing = excluded.doing, per = excluded.per, per_game = excluded.per_game, normal = excluded.normal, note = excluded.note;

-- Pictures are counted in write_log, which didn't know the game.
alter table public.write_log add column if not exists game_id text;

-- 2. What applies to someone, and stopping them. All internal. ------------------------------------------------------------------
-- Who someone is for a limit. g null: not about one game.
create or replace function public.limit_role(k text, who uuid, g text) returns text
language plpgsql stable security definer set search_path = public as $$
declare starter boolean;
begin
  if exists (select 1 from public.profiles p where p.id = who and p.is_founder) then return 'admin'; end if;
  if exists (select 1 from public.moderators m where m.profile_id = who and m.game_id is null) then return 'archmod'; end if;
  if exists (select 1 from public.moderators m where m.profile_id = who and m.appointed_at is not null and (g is null or m.game_id = g)) then return 'mod'; end if;
  starter := exists (select 1 from public.moderators m where m.profile_id = who and (g is null or m.game_id = g));
  -- As before: starting a game doesn't lift a new account's limits on messages, only those on building that game.
  if starter and k not in ('message', 'message_hour') then return 'starter'; end if;
  if (case when k in ('video', 'video_day') then exists (select 1 from public.profiles p where p.id = who and p.created_at > now() - interval '7 days')
           else auth.uid() is not null and public.is_new_account(who) end) then return 'new'; end if;  -- the SQL Editor and seeds aren't new
  return case when starter then 'starter' else 'villager' end;
end $$;

-- cap: how many, null for no limit. here: the game has amounts of its own, so only what's done there counts. apart: the games that do.
create or replace function public.limit_of(k text, who uuid, g text, out role text, out cap int, out per interval, out here boolean, out apart text[])
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare d public.limit_kinds%rowtype; s public.limit_settings%rowtype; r text;
begin
  select * into d from public.limit_kinds x where x.kind = k;
  if d.kind is null then raise exception 'There is no limit called %.', k; end if;
  r := public.limit_role(k, who, g);
  role := r; per := d.per;
  select coalesce(array_agg(distinct x.game_id), '{}') into apart from public.limit_settings x where d.per_game and x.kind = k and x.game_id is not null;
  here := coalesce(g = any(apart), false);
  select * into s from public.limit_settings x where x.kind = k and x.role = r and (x.game_id is null or (here and x.game_id = g))
  order by x.game_id nulls last limit 1;
  cap := case when s.id is not null then s.amount else (d.normal ->> r)::int end;
end $$;

-- The refusal, in words. again: when there's room for one more; the site shows it in the player's own time.
create or replace function public.limit_stop(k text, r text, cap int, again timestamptz default null) returns void
language plpgsql stable security definer set search_path = public as $$
declare d public.limit_kinds%rowtype; many text; span text; hint_text text;
begin
  select * into d from public.limit_kinds x where x.kind = k;
  if cap = 0 then raise exception '% is switched off right now.', d.doing using errcode = 'P0001'; end if;
  many := cap || ' ' || case when cap = 1 then d.one else d.many end;
  span := case d.per when interval '1 minute' then 'a minute' when interval '1 hour' then 'an hour' else 'a day' end;
  hint_text := coalesce('again:' || to_char(again at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '');
  if r = 'new' then raise exception 'New accounts can % % %.', d.verb, many, span using errcode = 'P0001', hint = hint_text; end if;
  raise exception 'Slow down a little: % % at most.', many, span using errcode = 'P0001', hint = hint_text;
end $$;

-- Stops `who` if they've done as many of these as they may. Called just before one more is added.
-- It looks for the cap-th newest one inside the time: if there is one, they're full, and there's room again once it's too old.
create or replace function public.limit_hold(k text, who uuid, g text) returns void
language plpgsql security definer set search_path = public as $$
declare l record; tbl text; person text; stamp text; only_these text := ''; place text := ''; nth timestamptz; joined timestamptz;
begin
  l := public.limit_of(k, who, g);
  if l.cap is null then return; end if;
  if l.cap = 0 then perform public.limit_stop(k, l.role, 0); end if;
  -- Where each kind is kept. These are the only names that reach the query below.
  case k
    when 'message', 'message_hour' then tbl := 'chat_messages'; person := 'author_id'; stamp := 'created_at'; only_these := $q$ and x.kind = 'chat'$q$;
    when 'reaction'   then tbl := 'chat_reactions'; person := 'profile_id';  stamp := 'created_at';
    when 'picture'    then tbl := 'write_log';      person := 'who';         stamp := 'at'; only_these := $q$ and x.kind = 'picture'$q$;
    when 'video', 'video_day' then tbl := 'videos'; person := 'added_by';    stamp := 'created_at';
    when 'draft'      then tbl := 'drafts';         person := 'author_id';   stamp := 'created_at'; only_these := ' and x.batch_id is null';
    when 'batch'      then tbl := 'draft_batches';  person := 'author_id';   stamp := 'created_at';
    when 'start_game' then tbl := 'games';          person := 'created_by';  stamp := 'created_at';
    when 'question'   then tbl := 'questions';      person := 'asked_by';    stamp := 'created_at';
    when 'answer'     then tbl := 'questions';      person := 'answered_by'; stamp := 'answered_at';
    when 'community'  then tbl := 'communities';    person := 'listed_by';   stamp := 'created_at';
    else raise exception 'Nothing counts the limit %.', k;
  end case;
  if l.here then place := ' and x.game_id = $3';
  elsif cardinality(l.apart) > 0 then place := ' and (x.game_id is null or x.game_id <> all($4))'; end if;
  execute format('select x.%1$I from public.%2$I x where x.%3$I = $1 and x.%1$I > now() - $2%4$s%5$s order by x.%1$I desc offset $5 limit 1', stamp, tbl, person, only_these, place)
    into nth using who, l.per, g, l.apart, l.cap - 1;
  if nth is null then return; end if;
  nth := nth + l.per;
  if l.role = 'new' then
    select p.created_at + case when k in ('video', 'video_day') then interval '7 days' else interval '2 days' end into joined from public.profiles p where p.id = who;
    nth := least(nth, joined);
  end if;
  perform public.limit_stop(k, l.role, l.cap, nth);
end $$;

-- Votes are counted in write_log, since changing one counts too. log_kind: which votes.
create or replace function public.limit_votes(log_kind text, who uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l record;
begin
  l := public.limit_of('vote', who, null);
  if l.cap is null then return; end if;
  if not public.count_write(log_kind, who, l.cap, l.per) then perform public.limit_stop('vote', l.role, l.cap); end if;
end $$;

revoke execute on function public.limit_role(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.limit_of(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.limit_stop(text, text, int, timestamptz) from public, anon, authenticated;
revoke execute on function public.limit_hold(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.limit_votes(text, uuid) from public, anon, authenticated;

-- 3. The settings screen --------------------------------------------------------------------------------------------------------
-- Every limit with, per role, its normal amount, the village's and this game's. games: which games have their own.
create or replace function public.staff_limits(p_game text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare made jsonb;
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object(
    'kind', d.kind, 'section', d.section, 'title', d.title, 'note', d.note, 'per_game', d.per_game,
    'games', (select coalesce(jsonb_agg(distinct x.game_id), '[]') from public.limit_settings x where x.kind = d.kind and x.game_id is not null),
    'normal', d.normal,
    'village', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id is null),
    'game', (select coalesce(jsonb_object_agg(x.role, x.amount), '{}') from public.limit_settings x where x.kind = d.kind and x.game_id = p_game)
  ) order by d.position) into made
  from public.limit_kinds d where p_game is null or d.per_game;
  return coalesce(made, '[]');
end $$;

-- p_amounts: only the roles that change, each a whole number from 0 to 1000, null for no limit, or "normal" to drop what was set.
create or replace function public.set_limit(p_kind text, p_game text, p_amounts jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); d public.limit_kinds%rowtype; s public.limit_settings%rowtype;
  r text; v jsonb; amt int; said text := '';
  names jsonb := '{"new":"New accounts","villager":"Villagers","starter":"Starters","mod":"Game mods","archmod":"ArchMods","admin":"Admin"}';
begin
  if me is null or not public.runs_village(me) then raise exception 'Settings are for ArchMods and the Admin.' using errcode = 'P0001'; end if;
  select * into d from public.limit_kinds x where x.kind = p_kind;
  if d.kind is null then raise exception 'That limit isn''t here.' using errcode = 'P0001'; end if;
  if p_game is not null then
    if not d.per_game then raise exception 'That one is the same in every game.' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.games g where g.id = p_game and g.status <> 'archived') then raise exception 'That game isn''t here.' using errcode = 'P0001'; end if;
  end if;
  if p_amounts is null or jsonb_typeof(p_amounts) <> 'object' or p_amounts = '{}' then raise exception 'Nothing to change.' using errcode = 'P0001'; end if;
  if not public.count_write('limit_set', me, 100, interval '1 hour') then
    raise exception 'Slow down a little: 100 changes to settings an hour at most.' using errcode = 'P0001';
  end if;
  -- One change to a limit at a time.
  perform 1 from public.limit_kinds x where x.kind = p_kind for update;
  for r, v in select e.key, e.value from jsonb_each(p_amounts) e order by array_position(array['new', 'villager', 'starter', 'mod', 'archmod', 'admin'], e.key) loop
    if names ->> r is null then raise exception 'That role isn''t here.' using errcode = 'P0001'; end if;
    if r = 'admin' and not exists (select 1 from public.profiles p where p.id = me and p.is_founder) then
      raise exception 'Only the Admin changes the Admin''s own limits.' using errcode = 'P0001';
    end if;
    if v = '"normal"' then
      delete from public.limit_settings x where x.kind = p_kind and x.role = r and x.game_id is not distinct from p_game;
      said := said || ', ' || (names ->> r) || case when p_game is null then ' back to normal' else ' as the village' end;
      continue;
    end if;
    if jsonb_typeof(v) = 'null' then
      if r not in ('mod', 'archmod', 'admin') then raise exception '% always keep a number, 1000 at most.', names ->> r using errcode = 'P0001'; end if;
      amt := null;
    elsif jsonb_typeof(v) = 'number' and v::text ~ '^[0-9]{1,4}$' and v::text::int <= 1000 then amt := v::text::int;
    else raise exception 'Use a whole number from 0 to 1000.' using errcode = 'P0001'; end if;
    insert into public.limit_settings (kind, role, game_id, amount, set_by) values (p_kind, r, p_game, amt, me)
    on conflict (kind, role, coalesce(game_id, '')) do update set amount = excluded.amount, set_by = excluded.set_by, set_at = now();
    said := said || ', ' || (names ->> r) || ' ' || case when amt is null then 'no limit' when amt = 0 then 'off' else amt::text end;
  end loop;
  perform public.mod_note('limits_changed', p_game, null, p_ref => p_kind, p_subject => d.title || ': ' || substr(said, 3));
end $$;

revoke execute on function public.staff_limits(text) from public, anon;
revoke execute on function public.set_limit(text, text, jsonb) from public, anon;
grant execute on function public.staff_limits(text) to authenticated;
grant execute on function public.set_limit(text, text, jsonb) to authenticated;

-- 4. Everything that counted by itself now asks limit_hold ------------------------------------------------------------------------
create or replace function public.slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  if tg_table_name = 'chat_messages' then
    if new.kind = 'system' then return new; end if;
    perform public.limit_hold('message', new.author_id, new.game_id);
    perform public.limit_hold('message_hour', new.author_id, new.game_id);
  else  -- flags: fixed, so reporting can't be switched off
    select count(*) into recent from public.flags
    where reporter_id = new.reporter_id and created_at > now() - interval '1 hour';
    if recent >= 20 then
      raise exception 'Slow down a little: 20 reports an hour at most.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- What's left here is the "I'd use this" vote. A new account's messages and suggestions are amounts like any other now.
create or replace function public.new_account_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); joined timestamptz;
begin
  if me is null then return new; end if;  -- the SQL Editor and seeds
  if tg_table_name = 'game_votes' and public.is_new_account(me) then
    select created_at into joined from public.profiles where id = me;
    raise exception 'Your account is new, so you can vote for a game from % UTC.',
      to_char((joined + interval '2 days') at time zone 'UTC', 'FMDD Mon, HH24:MI') using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists new_account_limits on public.chat_messages;
drop trigger if exists new_account_limits on public.drafts;

create or replace function public.reactions_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.limit_hold('reaction', new.profile_id, new.game_id); return new; end $$;

create or replace function public.questions_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.limit_hold('question', new.asked_by, new.game_id); return new; end $$;

create or replace function public.videos_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.limit_hold('video', new.added_by, new.game_id);
  perform public.limit_hold('video_day', new.added_by, new.game_id);
  return new;
end $$;

create or replace function public.communities_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now(); new.status := 'waiting';
  new.decided_by := null; new.decided_at := null; new.decline_reason := null;
  perform public.limit_hold('community', new.listed_by, new.game_id);
  return new;
end $$;

create or replace function public.drafts_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.action = 'setup' then
    if octet_length(new.content::text) > 200000 then
      raise exception 'That setup is too big to send.' using errcode = 'P0001';
    end if;
  elsif octet_length(new.content::text) > 20000 then
    raise exception 'That''s too long to send. Split it into smaller changes.' using errcode = 'P0001';
  end if;
  -- Batch rows keep their batch's limits; the SQL Editor and seeds (no one signed in) aren't counted.
  if new.batch_id is not null or auth.uid() is null then return new; end if;
  perform public.limit_hold('draft', new.author_id, new.game_id);
  return new;
end $$;

create or replace function public.picture_upload_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me     uuid := auth.uid();
  folder text := split_part(new.name, '/', 1);
  g      text;
begin
  if new.bucket_id not in ('chat-images', 'guide-pictures', 'map-pictures') then return new; end if;
  if me is null then return new; end if;  -- the dashboard and the service key
  if not (new.bucket_id = 'chat-images' and folder in ('_site', '_talk')) then
    select x.id into g from public.games x where x.id = folder;
    if g is null then raise exception 'Pictures go in a game''s folder.' using errcode = 'P0001'; end if;
  end if;
  perform public.limit_hold('picture', me, g);
  -- Counted here, so taking a picture away doesn't make room for another.
  delete from public.write_log w where w.who = me and w.kind = 'picture' and w.at < now() - interval '1 day';
  insert into public.write_log (who, kind, game_id) values (me, 'picture', g);
  return new;
end $$;

create or replace function public.votes_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' then
    if current_setting('village.vote_counted', true) = tg_table_name then
      perform set_config('village.vote_counted', '', true);
      return new;
    end if;
    if new.value is not distinct from old.value then return new; end if;
  end if;
  perform public.limit_votes(tg_table_name, new.voter_id);
  if tg_op = 'INSERT' then perform set_config('village.vote_counted', tg_table_name, true); end if;
  return new;
end $$;

create or replace function public.video_votes_slow_down() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.limit_votes('video_votes', new.voter_id); return new; end $$;

-- The four below are the live versions, with only the counting changed.

CREATE OR REPLACE FUNCTION public.answer_question(q uuid, card uuid, reply text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.questions;
  words text := trim(coalesce(reply, ''));
begin
  if auth.uid() is null then raise exception 'Sign in to answer.'; end if;
  select * into r from public.questions where id = q for update;
  if r.id is null or r.status = 'removed' then raise exception 'That question is gone.'; end if;
  if r.status <> 'open' then raise exception 'That question has already been answered.'; end if;
  -- The entry must be in this game's app now: on Stable, in a Block that's on a Page.
  if not exists (
    select 1 from public.cards cd
    join public.card_pointers p on p.card_id = cd.id and p.channel = 'stable'
    join public.game_blocks b on b.game_id = cd.game_id and b.block_key = cd.block_key and b.page_key is not null
    where cd.id = card and cd.game_id = r.game_id) then
    raise exception 'Pick an entry that''s in the app.';
  end if;
  if char_length(words) < 3 then raise exception 'Write a short reply for the asker.'; end if;
  if char_length(words) > 500 then raise exception 'Keep the reply short: 500 characters at most.'; end if;
  perform public.limit_hold('answer', auth.uid(), r.game_id);
  update public.questions
  set status = 'answered', reply = words, answer_card_id = card, answer_draft_id = null,
      answered_by = auth.uid(), answered_at = now()
  where id = q;
  perform public.send_question_reply(q);
end $function$;

CREATE OR REPLACE FUNCTION public.send_batch(g text, block text, title text, source text, rows jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me    uuid := auth.uid();
  bid   uuid;
  r     jsonb;
  name  text;
  card  uuid;
  rev   bigint;
  did   uuid;
  k     int := 0; -- which row of the sheet this is
  cards uuid[] := '{}';
begin
  if me is null then raise exception 'Sign in to send a batch.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_blocks b where b.game_id = g and b.block_key = block) then
    raise exception 'That Block doesn''t exist.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(source, ''))) < 3 then
    raise exception 'Say where the sheet is from, so it can be credited.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 then
    raise exception 'There are no rows to send.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(rows) > 200 then
    raise exception 'A batch holds 200 rows at most. Send the rest as another batch.' using errcode = 'P0001';
  end if;

  perform public.limit_hold('batch', me, g);

  insert into public.draft_batches (game_id, block_key, title, source, author_id)
  values (g, block, left(trim(title), 160), left(trim(source), 300), me)
  returning id into bid;

  for r in select * from jsonb_array_elements(rows) loop
    k := k + 1;
    if jsonb_typeof(r -> 'content') <> 'object' then
      raise exception 'A row is missing its content.' using errcode = 'P0001';
    end if;
    if octet_length((r -> 'content')::text) > 20000 then
      raise exception 'A row is too long to send.' using errcode = 'P0001';
    end if;
    name := trim(coalesce(r -> 'content' ->> 'name', ''));
    if char_length(name) not between 1 and 120 then
      raise exception 'Every row needs a name of 1 to 120 characters ("%").', left(name, 40) using errcode = 'P0001';
    end if;
    card := nullif(r ->> 'card', '')::uuid;
    rev := nullif(r ->> 'revision', '')::bigint;
    if card is not null then
      if not exists (select 1 from public.cards c where c.id = card and c.game_id = g and c.block_key = block) then
        raise exception '"%" points at an entry that isn''t in this Block.', left(name, 40) using errcode = 'P0001';
      end if;
      if rev is null or not exists (select 1 from public.card_revisions cr where cr.id = rev and cr.card_id = card) then
        raise exception '"%" needs the version it was based on.', left(name, 40) using errcode = 'P0001';
      end if;
      if card = any(cards) then
        raise exception 'Two rows change the same entry ("%").', left(name, 40) using errcode = 'P0001';
      end if;
      cards := cards || card;
    end if;

    insert into public.drafts (game_id, block_key, card_id, base_revision_id, kind, title, content, source, theory, author_id, status, batch_id, created_at)
    values (g, block, card, case when card is null then null else rev end, 'fact', name, r -> 'content',
            left(coalesce(nullif(trim(r ->> 'source'), ''), trim(source)), 300),
            coalesce(r -> 'content' ->> 'flag', '') = 'unconfirmed', me, 'open', bid,
            now() + k * interval '1 microsecond')
    returning id into did;
    insert into public.draft_credits (draft_id, profile_id, role) values (did, me, 'author');
  end loop;
  return bid;
end $function$;

CREATE OR REPLACE FUNCTION public.start_game(p_title text, p_short text, p_platform text, p_release date, p_genre text, p_shade text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid    uuid := auth.uid();
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_short text := btrim(regexp_replace(coalesce(nullif(btrim(p_short), ''), p_title, ''), '\s+', ' ', 'g'));
  plat   text := btrim(regexp_replace(coalesce(p_platform, ''), '\s+', ' ', 'g'));
  v_genre text := btrim(regexp_replace(coalesce(p_genre, ''), '\s+', ' ', 'g'));
  base   text;
  gid    text;
  n      int := 1;
  dup    text;
begin
  if uid is null then raise exception 'Sign in to start a game.'; end if;
  if char_length(v_title) not between 2 and 120 then raise exception 'The game needs its name, 2 to 120 characters.'; end if;
  if char_length(v_short) not between 1 and 40 then raise exception 'The short name is 40 characters at most.'; end if;
  if char_length(plat) not between 1 and 80 then raise exception 'Say what it''s played on, 80 characters at most.'; end if;
  if char_length(v_genre) not between 1 and 40 then raise exception 'Say what kind of game it is, 40 characters at most.'; end if;
  if p_release is null or p_release < date '1970-01-01' or p_release > (current_date + interval '10 years')::date then
    raise exception 'The release date needs to be a real one (a guess is fine).';
  end if;
  if coalesce(p_shade, '') not in ('standard', 'cozy', 'fantasy', 'shooter', 'openworld') then raise exception 'Pick the look closest to the game.'; end if;

  -- The same game twice: same letters and digits as a title or short name already here (any status).
  select g.title into dup from public.games g
  where public.game_name_key(g.title) in (public.game_name_key(v_title), public.game_name_key(v_short))
     or public.game_name_key(g.short_title) in (public.game_name_key(v_title), public.game_name_key(v_short))
  limit 1;
  if dup is not null then raise exception '% is already in Village. Help build it there.', dup; end if;

  -- One new game a day each, unless staff set another amount, so nobody can fill the village with empty games.
  perform public.limit_hold('start_game', uid, null);

  -- Its address, from the short name: lowercase words joined by dashes, never clashing.
  base := left(trim(both '-' from regexp_replace(lower(v_short), '[^a-z0-9]+', '-', 'g')), 40);
  if char_length(base) < 2 then base := left(trim(both '-' from regexp_replace(lower(v_title), '[^a-z0-9]+', '-', 'g')), 40); end if;
  if char_length(base) < 2 then base := 'game'; end if;
  gid := base;
  while exists (select 1 from public.games where id = gid) loop
    n := n + 1; gid := base || '-' || n;
  end loop;

  insert into public.games (id, title, short_title, platform, release_date, status, preset, genre, shade, hue, popularity, created_by)
  values (gid, v_title, v_short, plat, p_release, 'draft', 'custom', v_genre, p_shade,
          case p_shade when 'cozy' then 'sun' when 'shooter' then 'sky' when 'openworld' then 'leaf' when 'fantasy' then 'berry' else 'sky' end,
          1000, uid);
  insert into public.moderators (profile_id, game_id) values (uid, gid) on conflict do nothing;
  return gid;
end $function$;

CREATE OR REPLACE FUNCTION public.vote_chat(p_message bigint, p_value integer)
 RETURNS TABLE(message_id bigint, helped integer, agree integer, disagree integer, votes integer, mine smallint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  me   uuid := auth.uid();
  msg  public.chat_messages%rowtype;
  what text;
  had  smallint;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if public.is_seed(me) then raise exception 'Seed accounts vote only through the seed script.' using errcode = 'P0001'; end if;
  if p_value is not null and p_value not in (1, -1) then raise exception 'That isn''t a vote.' using errcode = 'P0001'; end if;
  select v.value into had from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
  if had is distinct from p_value then
    if p_value is not null then
      select * into msg from public.chat_messages m where m.id = p_message;
      if msg.id is null or msg.removed_at is not null or msg.kind <> 'chat' then
        raise exception 'That message isn''t here any more.' using errcode = 'P0001';
      end if;
      -- What its post's topic is for (the post itself, or the post this replies to).
      select t.kind into what from public.chat_messages p join public.chat_topics t on t.id = p.topic_id
      where p.thread_key = msg.thread_key and p.thread_key = 'post:' || p.id and p.removed_at is null;
      if msg.topic_id is not null then
        if what is distinct from 'opinion' then raise exception 'This post isn''t one to agree or disagree with.' using errcode = 'P0001'; end if;
      elsif what is distinct from 'help' then
        raise exception 'Only replies in a Help post can be marked as helping.' using errcode = 'P0001';
      elsif p_value <> 1 then
        raise exception 'Replies can''t be voted down.' using errcode = 'P0001';
      elsif msg.author_id = me then
        raise exception 'Someone else has to say it helped.' using errcode = 'P0001';
      end if;
    end if;
    perform public.limit_votes('chat_vote', me);
    if p_value is null then
      delete from public.chat_votes v where v.message_id = p_message and v.profile_id = me;
    else
      insert into public.chat_votes (message_id, profile_id, value, game_id) values (p_message, me, p_value, msg.game_id)
      on conflict on constraint chat_votes_pkey do update set value = excluded.value, created_at = now();
    end if;
  end if;
  return query select * from public.chat_vote_counts(array[p_message]);
end $function$;

-- 5. Readout (every column should say true) ----------------------------------------------------------------------------------------
select
  (select count(*) = 13 from public.limit_kinds)                                                           as limits_are_there,
  not has_table_privilege('authenticated', 'public.limit_settings', 'select')
    and not has_table_privilege('authenticated', 'public.limit_settings', 'insert')
    and not has_table_privilege('authenticated', 'public.limit_settings', 'update')
    and not has_table_privilege('authenticated', 'public.limit_kinds', 'update')                            as nobody_writes_them_by_hand,
  has_function_privilege('authenticated', 'public.set_limit(text, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.set_limit(text, text, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.staff_limits(text)', 'execute')                          as visitors_cannot_reach_settings,
  not has_function_privilege('authenticated', 'public.limit_hold(text, uuid, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.limit_of(text, uuid, text)', 'execute')         as inner_parts_are_private,
  (select normal ->> 'admin' is null and normal ->> 'archmod' is null from public.limit_kinds where kind = 'video') as staff_videos_unlimited,
  not exists (select 1 from pg_trigger where tgname = 'new_account_limits' and tgrelid <> 'public.game_votes'::regclass) as new_accounts_counted_once;
