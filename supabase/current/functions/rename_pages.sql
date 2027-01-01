-- Last changed by 20261231950000_page_names.sql
CREATE OR REPLACE FUNCTION public.rename_pages(p_game text, p_pages jsonb, p_before jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
