-- Last changed by 20270116000000_sheet_numbers.sql
-- Before that: 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.save_sheet(p_id uuid, g text, b text, p jsonb, p_version integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me     uuid := auth.uid();
  had    public.player_sheets%rowtype;
  c      jsonb;
  h      jsonb;
  words  text;
  name   text;
  seen   text[] := '{}';
  chips  text[];
  chip   jsonb;
  own    jsonb := '[]'::jsonb;
  shown  jsonb;
  lines  jsonb;
  built  jsonb;
  bys    text[];
  made   int;
begin
  if me is null then raise exception 'Sign in to save your sheet.' using errcode = 'P0001'; end if;
  if p_id is null or jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'rows') is distinct from 'array'
     or jsonb_typeof(coalesce(p -> 'own', '[]'::jsonb)) <> 'array' or octet_length(p::text) > 300000 then
    raise exception 'That isn''t a sheet.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p -> 'rows') > 500 then raise exception 'Your sheet is full: 500 rows at most.' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p -> 'own', '[]'::jsonb)) > 12 then
    raise exception 'A sheet has 12 columns of your own at most.' using errcode = 'P0001';
  end if;
  -- Counted before the sheet is looked at, so checking it can't be made to run without end.
  if not public.count_write('sheet', me, 600, interval '1 hour') then
    raise exception 'Slow down a little: your sheet will save in a while.' using errcode = 'P0001';
  end if;

  -- One player's saves wait for each other, so two at once can't both make the last sheet allowed, or both be the newest.
  perform pg_advisory_xact_lock(hashtextextended('sheet:' || me::text, 0));
  select * into had from public.player_sheets s where s.id = p_id;
  if had.id is not null and had.profile_id <> me then raise exception 'That sheet isn''t yours.' using errcode = 'P0001'; end if;
  if had.id is not null then
    g := had.game_id; b := had.block_key;
    if p_version is distinct from had.version then
      raise exception 'This sheet was changed on another device.' using errcode = 'P0001';
    end if;
  elsif p_version is not null then
    raise exception 'That sheet isn''t there any more.' using errcode = 'P0001';
  elsif (select count(*) from public.player_sheets s where s.profile_id = me and s.game_id = g) >= 50 then
    raise exception '50 sheets a game at most: delete one first.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.game_blocks x join public.games y on y.id = x.game_id
                 where x.game_id = g and x.block_key = b and x.type not in ('planner', 'tierlist') and y.status <> 'archived') then
    raise exception 'That Block isn''t in this game.' using errcode = 'P0001';
  end if;

  words := btrim(regexp_replace(coalesce(p ->> 'title', ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  if words = '' then words := 'My sheet'; end if;
  if char_length(words) > 60 then raise exception 'A sheet''s name is 60 characters at most.' using errcode = 'P0001'; end if;

  -- The player's own columns and their chips: a key and a name each, nothing else.
  for c in select x from jsonb_array_elements(coalesce(p -> 'own', '[]'::jsonb)) with ordinality t(x, o) order by o loop
    name := case when jsonb_typeof(c -> 'name') = 'string' then btrim(regexp_replace(c ->> 'name', '[[:space:][:cntrl:]]+', ' ', 'g')) end;
    if coalesce(c ->> 'key', '') !~ '^[a-z0-9]{1,12}$' or c ->> 'key' = any (seen) or char_length(coalesce(name, '')) not between 1 and 40 then
      raise exception 'Each of your columns needs a name of 40 characters or fewer.' using errcode = 'P0001';
    end if;
    seen := seen || (c ->> 'key');
    if jsonb_typeof(coalesce(c -> 'chips', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(c -> 'chips', '[]'::jsonb)) > 40 then
      raise exception 'A column has 40 chips at most.' using errcode = 'P0001';
    end if;
    chips := '{}'; chip := '[]'::jsonb;
    c := c || jsonb_build_object('name', name);
    for h in select x from jsonb_array_elements(coalesce(c -> 'chips', '[]'::jsonb)) with ordinality t(x, o) order by o loop
      name := case when jsonb_typeof(h -> 'name') = 'string' then btrim(regexp_replace(h ->> 'name', '[[:space:][:cntrl:]]+', ' ', 'g')) end;
      if coalesce(h ->> 'key', '') !~ '^[a-z0-9]{1,12}$' or h ->> 'key' = any (chips) or char_length(coalesce(name, '')) not between 1 and 30 then
        raise exception 'Each chip needs a name of 30 characters or fewer.' using errcode = 'P0001';
      end if;
      chips := chips || (h ->> 'key');
      chip := chip || jsonb_build_array(jsonb_build_object('key', h ->> 'key', 'name', name));
    end loop;
    -- A column that's a number per row has no chips: it says so, and nothing else about it is kept.
    own := own || jsonb_build_array(jsonb_build_object('key', c ->> 'key', 'name', c ->> 'name', 'chips', case when c ->> 'kind' = 'number' then '[]'::jsonb else chip end)
      || case when c ->> 'kind' = 'number' then jsonb_build_object('kind', 'number') else '{}'::jsonb end);
  end loop;

  -- The rows: every one an entry's id before anything reads it as one, each entry once.
  if exists (select 1 from jsonb_array_elements(p -> 'rows') r
             where coalesce(r ->> 'card', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'One of those rows isn''t in this game.' using errcode = 'P0001';
  end if;
  if (select count(distinct lower(r ->> 'card')) from jsonb_array_elements(p -> 'rows') r) <> jsonb_array_length(p -> 'rows') then
    raise exception 'Something is in that sheet twice.' using errcode = 'P0001';
  end if;
  -- Rebuilt in the player's order. A chip or column that was deleted leaves its ticks behind, and an entry that isn't in this
  -- game (any more) leaves its row: neither ever stops a player from saving.
  with r as (
    select x, o from jsonb_array_elements(p -> 'rows') with ordinality t(x, o)
  ), known as (
    select k ->> 'key' as col, n ->> 'key' as chip, i from jsonb_array_elements(own) k, jsonb_array_elements(k -> 'chips') with ordinality t(n, i)
  ), ticks as (
    select distinct r.o, e.key as col, v.chip from r
    cross join lateral jsonb_each(case when jsonb_typeof(r.x -> 'set') = 'object' then r.x -> 'set' else '{}'::jsonb end) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) v(chip)
  ), figures as (
    select k ->> 'key' as col from jsonb_array_elements(own) k where k ->> 'kind' = 'number'
  ), cells as (
    select t.o, t.col, jsonb_agg(t.chip order by k.i) as on_it from ticks t join known k on k.col = t.col and k.chip = t.chip group by t.o, t.col
    union all
    -- One number a row, and only a number: up to nine digits, three after the point. Anything else is left behind, like an unknown chip.
    select t.o, t.col, jsonb_build_array(min(t.chip)) from ticks t join figures f on f.col = t.col
    where t.chip ~ '^-?[0-9]{1,9}([.][0-9]{1,3})?$' group by t.o, t.col
  ), sets as (
    select o, jsonb_object_agg(col, on_it) as s from cells group by o
  )
  select coalesce(jsonb_agg(jsonb_build_object('card', a.id) || case when sets.s is null then '{}'::jsonb else jsonb_build_object('set', sets.s) end order by r.o), '[]'::jsonb)
  into lines
  from r join public.cards a on a.id = (r.x ->> 'card')::uuid and a.game_id = g left join sets on sets.o = r.o;

  -- Which columns show: the player's own, and the Block's by their keys. The site shows only ones the Block still has.
  bys := array(select 'own:' || (k ->> 'key') from jsonb_array_elements(own) k);
  if jsonb_typeof(p -> 'columns') = 'array' then
    if jsonb_array_length(p -> 'columns') > 120 then raise exception 'That''s too many columns.' using errcode = 'P0001'; end if;
    select coalesce(jsonb_agg(v.x order by v.i), '[]'::jsonb) into shown
    from (select x, min(i) as i from jsonb_array_elements_text(p -> 'columns') with ordinality t(x, i)
          where x = any (bys) or x ~ '^(field|stat):[^[:cntrl:]]{1,160}$' group by x) v;
  end if;
  built := jsonb_build_object('rows', lines, 'own', own) || case when shown is null then '{}'::jsonb else jsonb_build_object('columns', shown) end;
  if p ->> 'group' = any (bys) or p ->> 'group' ~ '^(field|stat):[^[:cntrl:]]{1,160}$' then
    built := built || jsonb_build_object('group', p ->> 'group');
  end if;
  if p #>> '{sort,by}' = any (bys || 'name'::text) or p #>> '{sort,by}' ~ '^(field|stat):[^[:cntrl:]]{1,160}$' then
    built := built || jsonb_build_object('sort', jsonb_build_object('by', p #>> '{sort,by}', 'down', (p #> '{sort,down}') is not distinct from 'true'::jsonb));
  end if;

  -- Saving keeps the sheet shared or private, as it was: a link shows the newest.
  if had.id is null then
    insert into public.player_sheets (id, profile_id, game_id, block_key, title, sheet) values (p_id, me, g, b, words, built) returning version into made;
  else
    update public.player_sheets s set title = words, sheet = built, version = s.version + 1, updated_at = now() where s.id = p_id returning s.version into made;
  end if;
  return made;
end $function$;
