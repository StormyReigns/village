-- Last changed by 20270129000000_more_maps.sql
CREATE OR REPLACE FUNCTION public.game_blocks_maps_ok()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  gone text;
begin
  if new.maps = 'null'::jsonb or new.maps = '[]'::jsonb then new.maps := null; end if;
  if new.maps is not null then
    if jsonb_typeof(new.maps) <> 'array' then raise exception 'Those aren''t maps.'; end if;
    if jsonb_array_length(new.maps) > 7 then raise exception 'A Block has 8 maps at most.'; end if;
    if octet_length(new.maps::text) > 400000 then raise exception 'The maps of % are too big together. Take out some labels or zones.', new.title; end if;
    if exists (select 1 from jsonb_array_elements(new.maps) x
               where jsonb_typeof(x) <> 'object' or coalesce(x ->> 'id', '') !~ '^[a-z0-9-]{1,40}$'
                  or jsonb_typeof(x -> 'name') is distinct from 'string' or char_length(btrim(x ->> 'name')) not between 1 and 40
                  or jsonb_typeof(x -> 'picture') is distinct from 'string') then
      raise exception 'Each map after the first needs an id, a name of 40 characters or fewer, and a picture.';
    end if;
    if (select count(distinct x ->> 'id') from jsonb_array_elements(new.maps) x) <> jsonb_array_length(new.maps) then
      raise exception 'Two maps of % have the same id.', new.title;
    end if;
    if new.look is distinct from 'map' or jsonb_typeof(new.map) is distinct from 'object' then
      raise exception '% needs its first map before it can have others.', new.title;
    end if;
  end if;
  -- A map that goes, with places still on it: their pins would be on nothing.
  if tg_op = 'UPDATE' and jsonb_typeof(old.maps) = 'array' then
    select o ->> 'name' into gone
    from jsonb_array_elements(old.maps) o
    where not exists (select 1 from jsonb_array_elements(coalesce(new.maps, '[]'::jsonb)) n where n ->> 'id' = o ->> 'id')
      and exists (select 1 from public.cards c join public.card_pointers p on p.card_id = c.id join public.card_revisions r on r.id = p.revision_id
                  where c.game_id = new.game_id and c.block_key = new.block_key and r.content -> 'spot' ->> 'map' = o ->> 'id')
    limit 1;
    if gone is not null then raise exception '% has places on it. Move them to another map first, or take them off.', gone; end if;
  end if;
  return new;
end $function$;
