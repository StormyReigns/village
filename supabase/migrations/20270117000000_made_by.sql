-- Credit to each game's developers (Build 75, 2026-12-30; docs/games.md, "Who made it"): one optional line on a game saying who
-- made it ("Intelligent Systems, published by Nintendo"), shown at the foot of its home, on its credits page and on the front page.
-- Run after 20270116000000_sheet_numbers.sql, BEFORE the site that goes with it is pushed. Safe to run twice, and the site that's
-- live now works before and after it.
--
-- What it changes:
-- 1. games.made_by: the line. Empty is fine. 2 to 120 characters, one line, no spaces at its ends. Same rights as the other
--    settings: everyone reads it, the game's moderators save it, anyone else signed in suggests it. No table policy changes.
--    The first time only, it fills in the three games there are, from their makers' own pages (named beside each).
-- 2. start_game, a second form with the line added. It calls the form there is today, so every check and the one-a-day limit are
--    that one's, and nothing about it changes. Both stay: the site uses today's when the box is left empty.
-- 3. ship_game (publishes a game settings Draft): accepts "madeBy". A few lines are added inside it as it is in the database now,
--    like 20270107000000. Every line it looks for must be there exactly once, or it stops and nothing at all is changed. If an older
--    migration that makes ship_game is ever run again, run 20270106000000, 20270107000000 and then this one after it.

begin;

-- 0. Run order --------------------------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'my_map')
     or to_regprocedure('public.start_game(text, text, text, date, text, text)') is null then
    raise exception 'Run 20270107000000_my_map.sql and everything before it first.';
  end if;
end $$;

-- 1. The line ---------------------------------------------------------------------------------------------------------
do $$
begin
  -- Only when the column is new, so running this again never brings back a line a moderator changed or took away.
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'made_by') then
    alter table public.games add column made_by text;
    -- nintendo.com, its store page: "Publisher: Nintendo", "Developer: Intelligent Systems".
    update public.games set made_by = 'Intelligent Systems, published by Nintendo' where id = 'fortunes-weave';
    -- nintendo.com, its store page: "Publisher: Nintendo". No developer is named there, so none is named here.
    update public.games set made_by = 'published by Nintendo' where id = 'ocarina-of-time';
    -- press.pokemon.com, 2025-09-12: "Developed by KOEI TECMO GAMES"; nintendo.com, its store page: "Publisher: Nintendo".
    update public.games set made_by = 'KOEI TECMO GAMES, published by Nintendo' where id = 'pokopia';
  end if;
end $$;
alter table public.games drop constraint if exists games_made_by_ok;
alter table public.games add constraint games_made_by_ok
  check (char_length(made_by) between 2 and 120 and made_by = btrim(made_by) and made_by !~ '[[:cntrl:]]');
-- The row rule ("mods change game settings") still lets only the game's moderators through.
grant update (made_by) on public.games to authenticated;

-- 2. Starting a game with it ------------------------------------------------------------------------------------------
create or replace function public.start_game(p_title text, p_short text, p_platform text, p_release date, p_genre text, p_shade text, p_made_by text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  uid    uuid := auth.uid();
  v_made text := nullif(btrim(regexp_replace(coalesce(p_made_by, ''), '\s+', ' ', 'g')), '');
  gid    text;
begin
  if uid is null then raise exception 'Sign in to start a game.'; end if;
  if char_length(v_made) not between 2 and 120 or v_made ~ '[[:cntrl:]]' then
    raise exception 'Who made it is 2 to 120 characters.';
  end if;
  -- Everything else is checked, counted and made there, for the same person.
  gid := public.start_game(p_title, p_short, p_platform, p_release, p_genre, p_shade);
  update public.games set made_by = v_made where id = gid and created_by = uid;
  return gid;
end $$;
revoke all on function public.start_game(text, text, text, date, text, text, text) from public, anon;
grant execute on function public.start_game(text, text, text, date, text, text, text) to authenticated;

-- 3. The lines added to ship_game -------------------------------------------------------------------------------------
do $patch$
declare
  c     record;
  def   text;
  times int;
begin
  for c in select * from (values
    -- A known setting.
    (1, $a$'releaseDate', 'genre', 'shade', 'cover',$a$, $b$'releaseDate', 'genre', 'madeBy', 'shade', 'cover',$b$),
    -- Checked, and compared with what it was when the Draft was sent, like the others.
    (2, $a$  if s ? 'myMap' and jsonb_typeof(s -> 'myMap')$a$,
$b$  if s ? 'madeBy' and (jsonb_typeof(s -> 'madeBy') not in ('string', 'null') or s ->> 'madeBy' ~ '[[:cntrl:]]'
     or char_length(nullif(btrim(s ->> 'madeBy'), '')) not between 2 and 120) then
    raise exception 'Who made it is 2 to 120 characters, or empty.';
  end if;
  cur := cur || jsonb_build_object('madeBy', g.made_by);
  if s ? 'myMap' and jsonb_typeof(s -> 'myMap')$b$),
    -- Saved.
    (3, $a$(s ->> 'myMap')::boolean else my_map end,$a$, $b$(s ->> 'myMap')::boolean else my_map end,
    made_by      = case when s ? 'madeBy' then nullif(btrim(s ->> 'madeBy'), '') else made_by end,$b$)
  ) as v (n, was, now) order by n loop
    def := pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure);
    -- Already changed (this ran before). Line endings don't count, so it doesn't matter how it was pasted.
    continue when strpos(replace(def, E'\r', ''), replace(c.now, E'\r', '')) > 0;
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> 1 then
      raise exception 'Change % to ship_game didn''t find its line (found % times). Nothing was changed.', c.n, times;
    end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;
-- Still not callable from the browser: only ship_draft, which checks who's asking, calls it.
revoke all on function public.ship_game(public.drafts) from public, anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  has_column_privilege('authenticated', 'public.games', 'made_by', 'update')
    and not has_column_privilege('anon', 'public.games', 'made_by', 'update')                                    as moderators_can_save_it,
  has_column_privilege('anon', 'public.games', 'made_by', 'select')                                              as visitors_can_read_it,
  has_function_privilege('authenticated', 'public.start_game(text, text, text, date, text, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.start_game(text, text, text, date, text, text, text)', 'execute')
    and has_function_privilege('authenticated', 'public.start_game(text, text, text, date, text, text)', 'execute') as starting_is_signed_in_only,
  position('made_by      = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0     as suggested_lines_publish,
  position('my_map       = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0
    and position('default_skin = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0
    and position('rename_pages' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0      as other_settings_still_publish,
  not has_function_privilege('authenticated', 'public.ship_game(public.drafts)', 'execute')                      as publishing_stays_inside;
