-- Setup defaults (Build 53, 2026-12-28): a game's default skin, a Block's default view, and Picture fields.
-- Run after 20261216000000_zone_points.sql and 20261231950000_page_names.sql (both already run). Safe to run twice.
-- The site works before and after it, and running it changes nothing anyone sees: both new columns start empty.
--
-- What it changes:
-- 1. games.default_skin: the skin a visitor who never picked one sees. Empty: Clean, as today. Same rights as the
--    other settings: everyone reads it, the game's moderators save it, anyone else signed in suggests it.
-- 2. game_blocks.default_view: the view a Block opens in ("list"). Empty: the Block decides, as today. Same rights as
--    the rest of a Block's setup.
-- 3. ship_game (publishes a game settings Draft): accepts "defaultSkin".
-- 4. ship_setup (publishes a Block setup Draft): accepts "view", alone or with fields or a map, and a field of the new
--    kind "picture". A Block given a new type loses its default view, like the rest of its old look.
--
-- 3 and 4 change a few lines inside the two functions as they are in the database now, instead of pasting all 500 lines
-- again. Every line it looks for must be there exactly once, or it stops and nothing at all is changed. No table policy
-- changes. If an older migration that makes ship_game or ship_setup is ever run again, run this one again after it.
-- A later migration that writes either function out in full must include these lines (supabase/tests/
-- setup-defaults-check.mjs fails if they're lost).

begin;

-- 1 and 2. The two settings. Short lowercase words only; the app ignores one it doesn't know.
alter table public.games       add column if not exists default_skin text;
alter table public.game_blocks add column if not exists default_view text;
alter table public.games       drop constraint if exists games_default_skin_ok;
alter table public.games       add constraint games_default_skin_ok check (default_skin ~ '^[a-z]{1,20}$');
alter table public.game_blocks drop constraint if exists game_blocks_default_view_ok;
alter table public.game_blocks add constraint game_blocks_default_view_ok check (default_view ~ '^[a-z]{1,20}$');
-- A game's settings are granted one by one (20261220000000); the row rule still lets only its moderators through.
grant update (default_skin) on public.games to authenticated;

-- 3 and 4. The lines that change in the two publishing functions.
do $patch$
declare
  c     record;
  def   text;
  times int;
begin
  for c in select * from (values
    -- ship_game: a known setting, compared with what it was when the Draft was sent, checked, and saved.
    (1, 'public.ship_game(public.drafts)', $a$'paths', 'symbols', 'pages')) then$a$, $b$'paths', 'symbols', 'pages', 'defaultSkin')) then$b$),
    (2, 'public.ship_game(public.drafts)', $a$'symbols', g.symbols);$a$, $b$'symbols', g.symbols, 'defaultSkin', g.default_skin);$b$),
    (3, 'public.ship_game(public.drafts)', $a$  if s ? 'title' or s ? 'shortTitle' then$a$,
$b$  if nullif(s ->> 'defaultSkin', '') !~ '^[a-z]{1,20}$' then raise exception 'Pick one of the skins.'; end if;
  if s ? 'title' or s ? 'shortTitle' then$b$),
    (4, 'public.ship_game(public.drafts)', $a$then s -> 'symbols' else symbols end$a$,
$b$then s -> 'symbols' else symbols end,
    default_skin = case when s ? 'defaultSkin' then nullif(s ->> 'defaultSkin', '') else default_skin end$b$),
    -- ship_setup: a default view counts as a setup, and is checked and saved on its own.
    (5, 'public.ship_setup(public.drafts)', $a$or s ? 'map' or s ? 'type') then$a$, $b$or s ? 'map' or s ? 'type' or s ? 'view') then$b$),
    (6, 'public.ship_setup(public.drafts)', $a$  if s ? 'plan' then$a$,
$b$  if s ? 'view' then
    if coalesce(bef ->> 'view', '') <> coalesce(gb.default_view, '') then
      raise exception 'The setup of % changed since this was sent. Open Set up and send it again.', gb.title;
    end if;
    if nullif(s ->> 'view', '') !~ '^[a-z]{1,20}$' then raise exception 'Pick one of the Block''s views.'; end if;
    update public.game_blocks set default_view = nullif(s ->> 'view', '') where game_id = d.game_id and block_key = d.block_key;
  end if;
  if s ? 'plan' then$b$),
    (7, 'public.ship_setup(public.drafts)', $a$look = null, tier_setup = null, plan_setup = null,$a$, $b$look = null, default_view = null, tier_setup = null, plan_setup = null,$b$),
    -- ship_setup: the new kind of field.
    (8, 'public.ship_setup(public.drafts)', $a$'steps', 'writeup', 'tier') then$a$, $b$'steps', 'writeup', 'tier', 'picture') then$b$)
  ) as v (n, fn, was, now) order by n loop
    def := pg_get_functiondef(c.fn::regprocedure);
    -- Already changed (this ran before). Line endings don't count, so it doesn't matter how it was pasted.
    continue when strpos(replace(def, E'\r', ''), replace(c.now, E'\r', '')) > 0;
    times := (length(def) - length(replace(def, c.was, ''))) / length(c.was);
    if times <> 1 then
      raise exception 'Change % to % didn''t find its line (found % times). Nothing was changed.', c.n, c.fn, times;
    end if;
    execute replace(def, c.was, c.now);
  end loop;
end $patch$;

-- Neither can be called from the browser: only ship_draft, which checks who's asking, calls them (as before).
revoke all on function public.ship_game(public.drafts)  from public, anon, authenticated;
revoke all on function public.ship_setup(public.drafts) from public, anon, authenticated;

commit;

-- Readout (every column should say true) -------------------------------------------------------------------------
select
  not exists (select 1 from public.games where default_skin is not null and default_skin !~ '^[a-z]{1,20}$')
    and has_column_privilege('authenticated', 'public.games', 'default_skin', 'update')
    and not has_column_privilege('anon', 'public.games', 'default_skin', 'update')                          as moderators_can_save_a_skin,
  has_column_privilege('authenticated', 'public.game_blocks', 'default_view', 'update')                      as moderators_can_save_a_view,
  has_column_privilege('anon', 'public.games', 'default_skin', 'select')
    and has_column_privilege('anon', 'public.game_blocks', 'default_view', 'select')                         as visitors_can_read_both,
  position('default_skin = case' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0 as suggested_skins_publish,
  position('rename_pages' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0        as page_renames_still_publish,
  position('set default_view =' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) > 0 as suggested_views_publish,
  position('''picture'') then' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) > 0  as picture_fields_publish,
  position('j <= 300' in pg_get_functiondef('public.ship_setup(public.drafts)'::regprocedure)) > 0           as map_setups_still_publish,
  not has_function_privilege('authenticated', 'public.ship_game(public.drafts)', 'execute')
    and not has_function_privilege('authenticated', 'public.ship_setup(public.drafts)', 'execute')           as publishing_stays_inside;
