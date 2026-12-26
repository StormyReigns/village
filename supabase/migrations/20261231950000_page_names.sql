-- Renaming a game's Pages in Game settings (Build 49, 2026-12-26). Safe to run twice.
-- Run any time after 20261215000000_item_symbols.sql and 20261220100000_limits.sql (both already run).
-- The site works before and after it. Running it renames nothing.
--
-- A Page's address and its name are kept apart: page_key ("units") is in every link; title ("Units") and short (the
-- word in the bottom bar) are only shown. A rename changes title and short, never page_key, so no link moves.
--
-- What it changes:
-- 1. rename_pages(game, pages, before): new, and the only way to rename. The game's moderators only, 60 times an
--    hour. Refused: a Page that isn't in the game, one renamed since the settings were opened, an empty or too long
--    name, or a name another Page of the game has.
-- 2. ship_game: a game settings Draft can carry "pages", so anyone signed in can suggest a rename and the game's
--    moderators publish it. The rest is word for word the one from 20261215000000.
-- 3. The browser can no longer change an existing Page by hand (nothing on the site does), so nobody can change a
--    Page's address and break its links. Adding a Page, and taking back an empty one, stay as they were.
--
-- If 20261204000000 or 20261215000000 is ever run again, run this one again after it (otherwise a suggested rename
-- can't be published; nothing else breaks).

do $$
begin
  if to_regprocedure('public.count_write(text, uuid, integer, interval)') is null
     or to_regprocedure('public.game_symbols_ok(jsonb)') is null then
    raise exception 'Run 20261215000000_item_symbols.sql and 20261220100000_limits.sql first.';
  end if;
end $$;

-- 1. Renaming ---------------------------------------------------------------------------------------------------
-- p_pages and p_before are lists of { "key", "title", "short" }: the new names, and the names those Pages had when
-- the settings were opened. An empty short becomes the name's first word, as for a new Page (ship_structure).
create or replace function public.rename_pages(p_game text, p_pages jsonb, p_before jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me      uuid := auth.uid();
  item    jsonb;
  was     jsonb;
  pg      public.app_pages;
  v_title text;
  v_short text;
  dup     text;
  -- Characters that take no room or turn the text around: a name of only these would look empty.
  unseen  text := '[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]';
begin
  if me is null or not coalesce(public.is_moderator(p_game), false) then
    raise exception 'Only this game''s moderators can rename its Pages.' using errcode = 'P0001';
  end if;
  if p_pages is null or jsonb_typeof(p_pages) <> 'array' then
    raise exception 'There are no Page names in this.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_pages) not between 1 and 60 then
    raise exception 'There are no Page names in this, or too many.' using errcode = 'P0001';
  end if;
  if (select count(distinct x ->> 'key') from jsonb_array_elements(p_pages) x) <> jsonb_array_length(p_pages) then
    raise exception 'A Page is renamed once at a time.' using errcode = 'P0001';
  end if;
  if not public.count_write('page_name', me, 60, interval '1 hour') then
    raise exception 'That''s a lot of renaming for one hour. Try again later.' using errcode = 'P0001';
  end if;

  -- One rename at a time in a game, so two can't both take the same name.
  perform 1 from public.app_pages where game_id = p_game order by page_key for update;

  for item in select x from jsonb_array_elements(p_pages) x loop
    select * into pg from public.app_pages where game_id = p_game and page_key = item ->> 'key';
    if pg.page_key is null then
      raise exception 'One of those Pages isn''t in the app any more.' using errcode = 'P0001';
    end if;

    was := null;
    if jsonb_typeof(p_before) = 'array' then
      select x into was from jsonb_array_elements(p_before) x where x ->> 'key' = pg.page_key limit 1;
    end if;
    if (was ->> 'title') is distinct from pg.title or (was ->> 'short') is distinct from pg.short then
      raise exception 'The Page % was renamed since this was sent. Open the settings and send yours again.', pg.title using errcode = 'P0001';
    end if;

    v_title := btrim(regexp_replace(regexp_replace(coalesce(item ->> 'title', ''), unseen, '', 'g'), '\s+', ' ', 'g'));
    v_short := btrim(regexp_replace(regexp_replace(coalesce(item ->> 'short', ''), unseen, '', 'g'), '\s+', ' ', 'g'));
    if char_length(v_title) not between 1 and 40 then
      raise exception 'A Page needs a name of 40 characters or fewer.' using errcode = 'P0001';
    end if;
    if v_short = '' then v_short := left(split_part(v_title, ' ', 1), 24); end if;
    if char_length(v_short) > 24 then
      raise exception 'The bottom bar''s word is 24 characters at most.' using errcode = 'P0001';
    end if;

    update public.app_pages set title = v_title, short = v_short where game_id = p_game and page_key = pg.page_key;
  end loop;

  -- Checked after all of them, so two Pages can swap names.
  select a.title into dup from public.app_pages a
  join public.app_pages b on b.game_id = a.game_id and b.page_key <> a.page_key and lower(b.title) = lower(a.title)
  where a.game_id = p_game and a.page_key in (select x ->> 'key' from jsonb_array_elements(p_pages) x)
  limit 1;
  if dup is not null then
    raise exception 'Another Page is already called %. Pick a name of its own.', dup using errcode = 'P0001';
  end if;
end $$;
revoke execute on function public.rename_pages(text, jsonb, jsonb) from public, anon;
grant execute on function public.rename_pages(text, jsonb, jsonb) to authenticated;

-- 2. Publishing a game settings Draft that renames Pages -----------------------------------------------------------
create or replace function public.ship_game(d public.drafts) returns void
language plpgsql security definer set search_path = public as $$
declare
  s       jsonb := d.content -> 'game';
  bef     jsonb := coalesce(d.content -> 'before', '{}'::jsonb);
  g       public.games;
  cur     jsonb;
  k       text;
  v_title text;
  v_short text;
  v_plat  text;
  v_genre text;
  v_date  date;
  v_cover text;
  uuid_re text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  dup     text;
begin
  select * into g from public.games where id = d.game_id for update;
  if g.id is null then raise exception 'That game isn''t in Village any more.'; end if;
  if s is null or jsonb_typeof(s) <> 'object' or s = '{}'::jsonb then raise exception 'This Draft has no settings in it.'; end if;
  if exists (select 1 from jsonb_object_keys(s) x where x not in ('title', 'shortTitle', 'platform', 'releaseDate', 'genre', 'shade', 'cover', 'paths', 'symbols', 'pages')) then
    raise exception 'That setting can''t be changed here.';
  end if;
  if octet_length(d.content::text) > 20000 then raise exception 'Those settings are too big to send.'; end if;

  -- Nothing it changes may have changed since it was sent.
  cur := jsonb_build_object('title', g.title, 'shortTitle', g.short_title, 'platform', g.platform, 'releaseDate', g.release_date::text,
                            'genre', g.genre, 'shade', g.shade, 'cover', g.cover, 'paths', g.paths,
                            'symbols', g.symbols);
  -- (Page names are checked one Page at a time, in rename_pages.)
  for k in select x from jsonb_object_keys(s) x where x <> 'pages' loop
    if coalesce(bef -> k, 'null'::jsonb) is distinct from coalesce(cur -> k, 'null'::jsonb) then
      raise exception 'The settings of % changed since this was sent. Open them and send yours again.', coalesce(g.short_title, g.title);
    end if;
  end loop;

  v_title := case when s ? 'title' then btrim(regexp_replace(coalesce(s ->> 'title', ''), '\s+', ' ', 'g')) else g.title end;
  v_short := case when s ? 'shortTitle' then btrim(regexp_replace(coalesce(s ->> 'shortTitle', ''), '\s+', ' ', 'g')) else g.short_title end;
  v_plat  := case when s ? 'platform' then btrim(regexp_replace(coalesce(s ->> 'platform', ''), '\s+', ' ', 'g')) else g.platform end;
  v_genre := case when s ? 'genre' then btrim(regexp_replace(coalesce(s ->> 'genre', ''), '\s+', ' ', 'g')) else g.genre end;
  if char_length(coalesce(v_title, '')) not between 2 and 120 then raise exception 'The game needs its name, 2 to 120 characters.'; end if;
  if s ? 'shortTitle' and char_length(v_short) not between 1 and 40 then raise exception 'The short name is 1 to 40 characters.'; end if;
  if s ? 'platform' and char_length(v_plat) not between 1 and 80 then raise exception 'Say what it''s played on, 80 characters at most.'; end if;
  if s ? 'genre' and char_length(v_genre) not between 1 and 40 then raise exception 'Say what kind of game it is, 40 characters at most.'; end if;
  if s ? 'releaseDate' then
    begin v_date := (s ->> 'releaseDate')::date; exception when others then v_date := null; end;
    if v_date is null or v_date < date '1970-01-01' or v_date > (current_date + interval '10 years')::date then
      raise exception 'The release date needs to be a real one (a guess is fine).';
    end if;
  end if;
  if s ? 'shade' and coalesce(s ->> 'shade', '') not in ('standard', 'cozy', 'fantasy', 'shooter', 'openworld') then
    raise exception 'Pick the look closest to the game.';
  end if;

  -- Symbols: picked from Village's library, each with a name and a Page hue (game_symbols_ok).
  if s ? 'symbols' and (jsonb_typeof(s -> 'symbols') <> 'array' or not public.game_symbols_ok(s -> 'symbols')) then
    raise exception 'Each symbol needs a name of 40 characters or fewer, a symbol from the library and a color; 60 at most.';
  end if;

  -- A new name mustn't be another game's.
  if s ? 'title' or s ? 'shortTitle' then
    select o.title into dup from public.games o
    where o.id <> g.id and (public.game_name_key(o.title) in (public.game_name_key(v_title), public.game_name_key(v_short))
       or public.game_name_key(o.short_title) in (public.game_name_key(v_title), public.game_name_key(v_short)))
    limit 1;
    if dup is not null then raise exception '% is another game in Village. Pick a name that''s this game''s own.', dup; end if;
  end if;

  -- A cover: one of our uploads for this game, by the Draft's author or one of its moderators; or none.
  if s ? 'cover' then
    v_cover := nullif(s ->> 'cover', '');
    if v_cover is not null then
      if v_cover !~ ('^' || regexp_replace(g.id, '[^a-z0-9-]', '', 'g') || '/' || uuid_re || '/' || uuid_re || '\.(webp|jpg|gif|png)$') then
        raise exception 'That cover isn''t one of ours.';
      end if;
      if split_part(v_cover, '/', 2) <> d.author_id::text and not exists (
           select 1 from public.moderators m where m.profile_id::text = split_part(v_cover, '/', 2) and (m.game_id = g.id or m.game_id is null)) then
        raise exception 'That cover was uploaded by someone else.';
      end if;
    end if;
  end if;

  -- Routes: a question and 2 to 8 options, keeping every route the game already has.
  if s ? 'paths' then
    if jsonb_typeof(s -> 'paths') = 'null' then
      if g.paths is not null then raise exception 'A game''s routes can''t be taken away here: entries depend on them.'; end if;
    else
      if not public.game_paths_ok(s -> 'paths') then raise exception 'Routes need a question and 2 to 8 choices, each with a name.'; end if;
      if g.paths is not null and exists (
           select 1 from jsonb_array_elements(g.paths -> 'options') o
           where not exists (select 1 from jsonb_array_elements(s -> 'paths' -> 'options') n where n ->> 'key' = o ->> 'key')) then
        raise exception 'Every route the game already has stays: entries depend on them. Rename one instead.';
      end if;
    end if;
  end if;

  update public.games set
    title        = v_title,
    short_title  = case when s ? 'shortTitle' then v_short else short_title end,
    platform     = case when s ? 'platform' then v_plat else platform end,
    genre        = case when s ? 'genre' then v_genre else genre end,
    release_date = case when s ? 'releaseDate' then v_date else release_date end,
    shade        = case when s ? 'shade' then s ->> 'shade' else shade end,
    cover        = case when s ? 'cover' then v_cover else cover end,
    paths        = case when s ? 'paths' then nullif(s -> 'paths', 'null'::jsonb) else paths end,
    symbols      = case when s ? 'symbols' then s -> 'symbols' else symbols end
  where id = g.id;

  -- Page names: the same checks as a moderator's own rename.
  if s ? 'pages' then perform public.rename_pages(g.id, s -> 'pages', bef -> 'pages'); end if;

  update public.drafts
  set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;
end $$;

revoke all on function public.ship_game(public.drafts) from public, anon, authenticated;

-- 3. An existing Page changes only through rename_pages -------------------------------------------------------------
drop policy if exists "mods change pages" on public.app_pages;
revoke update on public.app_pages from anon, authenticated;

-- 4. Readout (every column should say true) -------------------------------------------------------------------------
select
  has_function_privilege('authenticated', 'public.rename_pages(text, jsonb, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.rename_pages(text, jsonb, jsonb)', 'execute')         as signed_in_only,
  position('rename_pages' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0    as suggested_renames_publish,
  position('game_symbols_ok' in pg_get_functiondef('public.ship_game(public.drafts)'::regprocedure)) > 0 as other_settings_still_checked,
  not has_function_privilege('authenticated', 'public.ship_game(public.drafts)', 'execute')              as publishing_stays_inside,
  not has_any_column_privilege('authenticated', 'public.app_pages', 'update')
    and not has_any_column_privilege('anon', 'public.app_pages', 'update')                               as addresses_cannot_change,
  has_table_privilege('authenticated', 'public.app_pages', 'insert')
    and has_table_privilege('authenticated', 'public.app_pages', 'select')
    and has_table_privilege('anon', 'public.app_pages', 'select')                                        as adding_and_reading_still_work;
