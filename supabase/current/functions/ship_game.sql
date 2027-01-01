-- Last changed by 20270117000000_made_by.sql
-- Before that: 20261204000000_game_settings.sql, 20261215000000_item_symbols.sql, 20261231950000_page_names.sql, 20270106000000_setup_defaults.sql, 20270107000000_my_map.sql
CREATE OR REPLACE FUNCTION public.ship_game(d drafts)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if exists (select 1 from jsonb_object_keys(s - 'myMap') x where x not in ('title', 'shortTitle', 'platform', 'releaseDate', 'genre', 'madeBy', 'shade', 'cover', 'paths', 'symbols', 'pages', 'defaultSkin')) then
    raise exception 'That setting can''t be changed here.';
  end if;
  if octet_length(d.content::text) > 20000 then raise exception 'Those settings are too big to send.'; end if;

  -- Nothing it changes may have changed since it was sent.
  cur := jsonb_build_object('title', g.title, 'shortTitle', g.short_title, 'platform', g.platform, 'releaseDate', g.release_date::text,
                            'genre', g.genre, 'shade', g.shade, 'cover', g.cover, 'paths', g.paths,
                            'symbols', g.symbols, 'defaultSkin', g.default_skin);
  -- (Page names are checked one Page at a time, in rename_pages.)
  if s ? 'madeBy' and (jsonb_typeof(s -> 'madeBy') not in ('string', 'null') or s ->> 'madeBy' ~ '[[:cntrl:]]'
     or char_length(nullif(btrim(s ->> 'madeBy'), '')) not between 2 and 120) then
    raise exception 'Who made it is 2 to 120 characters, or empty.';
  end if;
  cur := cur || jsonb_build_object('madeBy', g.made_by);
  if s ? 'myMap' and jsonb_typeof(s -> 'myMap') <> 'boolean' then raise exception 'My map is on or off.'; end if;
  cur := cur || jsonb_build_object('myMap', g.my_map);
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
  if nullif(s ->> 'defaultSkin', '') !~ '^[a-z]{1,20}$' then raise exception 'Pick one of the skins.'; end if;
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
    my_map       = case when s ? 'myMap' then (s ->> 'myMap')::boolean else my_map end,
    made_by      = case when s ? 'madeBy' then nullif(btrim(s ->> 'madeBy'), '') else made_by end,
    title        = v_title,
    short_title  = case when s ? 'shortTitle' then v_short else short_title end,
    platform     = case when s ? 'platform' then v_plat else platform end,
    genre        = case when s ? 'genre' then v_genre else genre end,
    release_date = case when s ? 'releaseDate' then v_date else release_date end,
    shade        = case when s ? 'shade' then s ->> 'shade' else shade end,
    cover        = case when s ? 'cover' then v_cover else cover end,
    paths        = case when s ? 'paths' then nullif(s -> 'paths', 'null'::jsonb) else paths end,
    symbols      = case when s ? 'symbols' then s -> 'symbols' else symbols end,
    default_skin = case when s ? 'defaultSkin' then nullif(s ->> 'defaultSkin', '') else default_skin end
  where id = g.id;

  -- Page names: the same checks as a moderator's own rename.
  if s ? 'pages' then perform public.rename_pages(g.id, s -> 'pages', bef -> 'pages'); end if;

  update public.drafts
  set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = d.id;
end $function$;
