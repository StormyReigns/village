-- Pokopia gets its World Page, with My map on (Build 55, 2026-12-29; docs/blocks/world.md, "My map").
-- Run after 20270107000000_my_map.sql AND after the site that goes with it is live: run earlier, players would see an empty
-- World Page with nothing to do on it.
--
-- Pokopia had no World Page and no map Block, and the Workshop can't add a map Block. This adds, at the end of its Pages:
--   * the Page "World": the map pin symbol, in slate, the only Page color Pokopia isn't using (teal is Buildings')
--   * its Block "Places": the community map, empty and without a picture until builders add one
-- and turns the My map setting on. Safe to run twice: if Pokopia already has a World Page it does nothing, so it never
-- switches back on something a moderator switched off. Where there's no Pokopia (the database on Matt's PC), it does nothing.

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'my_map') then
    raise exception 'Run 20270107000000_my_map.sql first.';
  end if;
  if not exists (select 1 from public.games where id = 'pokopia')
     or exists (select 1 from public.app_pages where game_id = 'pokopia' and page_key = 'world') then return; end if;
  if exists (select 1 from public.game_blocks where game_id = 'pokopia' and block_key = 'places') then
    raise exception 'Pokopia already has a Block called "places". Nothing was changed.';
  end if;

  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position)
  select 'pokopia', 'world', 'World', 'World', 'MapPin', 'slate', '', coalesce(max(position) + 1, 0) from public.app_pages where game_id = 'pokopia';
  insert into public.game_blocks (game_id, block_key, page_key, type, look, title, icon, filters, position)
  select 'pokopia', 'places', 'world', 'collection', 'map', 'Places', 'MapPin', array['Region', 'Group'], coalesce(max(position) + 1, 0)
  from public.game_blocks where game_id = 'pokopia';
  update public.games set my_map = true where id = 'pokopia';
end $$;

-- Readout (every column should say true) -------------------------------------------------------------------------------
select
  exists (select 1 from public.app_pages where game_id = 'pokopia' and page_key = 'world')                                     as world_page,
  exists (select 1 from public.game_blocks where game_id = 'pokopia' and page_key = 'world' and look = 'map')                  as community_map,
  coalesce((select my_map from public.games where id = 'pokopia'), false)                                                      as my_map_on,
  not exists (select 1 from public.games where my_map and id <> 'pokopia')                                                     as only_in_pokopia;
