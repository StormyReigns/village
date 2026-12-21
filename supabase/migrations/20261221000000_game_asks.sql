-- Asking for a game that has no app yet (Build 20, 2026-12-20; docs/home.md, "When search finds no game"). Safe to
-- run twice. Run after 20261220100000_limits.sql (it uses its count_write), in the SQL Editor as usual. Nothing else
-- needs to run with it.
--
-- The site works before and after: until this runs, "Ask for it" says it couldn't be sent and Most wanted stays hidden.
--
--   game_asks      "Ask for it": a row means this player wants an app for this game. One per player per game name,
--                  the name matched by its letters and digits only (name_key, the same rule start_game uses to spot
--                  the same game twice), so "elden ring", "Elden Ring" and "Elden-Ring!" are one game. The database
--                  makes the key and tidies the spacing; the browser can't choose either. A player reads, adds and
--                  takes away only their own rows; nobody else sees who asked. No update. 30 asks an hour per player
--                  (counted in write_log, so asking and taking it back counts every time). Not for a game already in
--                  Village (any status but archived).
--   game_id        when someone starts a game with an asked-for name, its asks are linked to it (a trigger on games),
--                  so the people who asked can be told it opened, and it leaves Most wanted.
--   wanted_games(max_rows)   the most-asked-for games not started yet: a name (the spelling most askers used), its
--                  key and how many asked. Counts only, never who. Signed-out visitors read it (the front page).
--   wanted_count(name)       how many asked for one name: "Asked. 4 players want Elden Ring." Signed-out too.

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null then
    raise exception 'Run 20261220100000_limits.sql first: this uses its count_write.';
  end if;
  if to_regprocedure('public.game_name_key(text)') is null then
    raise exception 'Run 20261201000000_start_game.sql first: this uses its game_name_key.';
  end if;
end $$;

-- 1. The asks ---------------------------------------------------------------------------------------------------------
create table if not exists public.game_asks (
  name_key   text not null,
  asker_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null,
  game_id    text references public.games (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (name_key, asker_id),
  constraint game_asks_name_length check (char_length(name) between 2 and 80),
  constraint game_asks_key_length check (char_length(name_key) between 2 and 80)
);
create index if not exists game_asks_open_idx on public.game_asks (name_key) where game_id is null;
create index if not exists game_asks_asker_idx on public.game_asks (asker_id, created_at);
alter table public.game_asks enable row level security;

drop policy if exists "read my asks" on public.game_asks;
create policy "read my asks" on public.game_asks for select to authenticated
  using (asker_id = auth.uid());
drop policy if exists "ask for a game" on public.game_asks;
create policy "ask for a game" on public.game_asks for insert to authenticated
  with check (asker_id = auth.uid() and game_id is null);
drop policy if exists "take back an ask" on public.game_asks;
create policy "take back an ask" on public.game_asks for delete to authenticated
  using (asker_id = auth.uid());

revoke all on public.game_asks from public, anon, authenticated;
grant select, delete on public.game_asks to authenticated;
-- Only the name: the key, the date and the link are the database's.
grant insert (name) on public.game_asks to authenticated;

-- The date is the moment a row arrives (20261111130000).
drop trigger if exists a0_created_at_now on public.game_asks;
create trigger a0_created_at_now before insert or update on public.game_asks
  for each row execute function public.created_at_now();

-- The database makes the key and tidies the name, refuses a game already here, and holds the pace: 30 asks an hour.
create or replace function public.game_asks_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  new.asker_id := me;
  new.game_id := null;
  new.name := btrim(regexp_replace(coalesce(new.name, ''), '\s+', ' ', 'g'));
  new.name_key := public.game_name_key(new.name);
  if char_length(new.name) not between 2 and 80 or char_length(new.name_key) < 2 then
    raise exception 'Give the game''s name: 2 to 80 characters.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.games g where g.status <> 'archived'
             and new.name_key in (public.game_name_key(g.title), public.game_name_key(g.short_title))) then
    raise exception 'That game is already in Village.' using errcode = 'P0001';
  end if;
  if not public.count_write('game_asks', me, 30, interval '1 hour') then
    raise exception 'Slow down a little: 30 asks an hour at most.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.game_asks_check() from public, anon, authenticated;
drop trigger if exists game_asks_check on public.game_asks;
create trigger game_asks_check before insert on public.game_asks
  for each row execute function public.game_asks_check();

-- 2. A started game takes its asks with it ----------------------------------------------------------------------------
create or replace function public.game_asks_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    update public.game_asks set game_id = new.id
    where game_id is null and name_key in (public.game_name_key(new.title), public.game_name_key(new.short_title));
  exception when others then
    -- Never fail starting a game: the asks just stay in Most wanted until a moderator tidies them.
    raise warning 'Asks for % not linked to the new game: %', new.id, sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.game_asks_link() from public, anon, authenticated;
drop trigger if exists game_asks_link on public.games;
create trigger game_asks_link after insert on public.games
  for each row execute function public.game_asks_link();

-- 3. What everyone reads: counts, never who ---------------------------------------------------------------------------
-- Security definer because the rows themselves are private; these return only names, keys and counts.
create or replace function public.wanted_games(max_rows int default 5)
returns table (name text, name_key text, asks int)
language sql stable security definer set search_path = public as $$
  select mode() within group (order by a.name) as name, a.name_key, count(*)::int as asks
  from public.game_asks a
  where a.game_id is null
  group by a.name_key
  order by count(*) desc, min(a.created_at)
  limit least(greatest(coalesce(max_rows, 5), 1), 50)
$$;
revoke execute on function public.wanted_games(int) from public;
grant execute on function public.wanted_games(int) to anon, authenticated;

create or replace function public.wanted_count(game_name text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.game_asks a
  where a.game_id is null and a.name_key = public.game_name_key(game_name)
$$;
revoke execute on function public.wanted_count(text) from public;
grant execute on function public.wanted_count(text) to anon, authenticated;

-- 4. Readout ----------------------------------------------------------------------------------------------------------
-- Every line should say true.
select
  (select relrowsecurity from pg_class where oid = 'public.game_asks'::regclass) as asks_have_row_security,
  not has_table_privilege('anon', 'public.game_asks', 'select') as signed_out_cannot_read_asks,
  not has_table_privilege('authenticated', 'public.game_asks', 'update') as nobody_changes_an_ask,
  has_column_privilege('authenticated', 'public.game_asks', 'name', 'insert') as players_can_ask,
  not has_column_privilege('authenticated', 'public.game_asks', 'name_key', 'insert') as players_cannot_choose_the_key,
  (select count(*) = 1 from pg_trigger where tgname = 'game_asks_check' and not tgisinternal) as asks_checked_and_capped,
  (select count(*) = 1 from pg_trigger where tgname = 'game_asks_link' and not tgisinternal) as started_games_take_their_asks,
  has_function_privilege('anon', 'public.wanted_games(integer)', 'execute') as front_page_reads_most_wanted,
  not has_function_privilege('anon', 'public.game_asks_check()', 'execute') as check_is_internal;
