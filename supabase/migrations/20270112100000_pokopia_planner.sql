-- Pokopia gets a Planner Page, for sheets (Build 59, 2026-12-29; docs/blocks/planner.md, "Sheets").
-- Run after 20270112000000_sheets.sql AND after the site that goes with it is live: the site before it doesn't know a Planner
-- without a party, so players would see an empty Page.
--
-- Pokopia had no Planner, and the Workshop can only add one that picks a party. This adds, at the end of its Pages:
--   * the Page "Planner": the clipboard symbol, in slate, the Planner's color (the World Page shares it: all eight are taken)
--   * its Block "Your sheets": a Planner with sheets and no party
-- Safe to run twice: if Pokopia already has a Planner Page it does nothing. Where there's no Pokopia, it does nothing.

do $$
begin
  if to_regclass('public.player_sheets') is null then raise exception 'Run 20270112000000_sheets.sql first.'; end if;
  if not exists (select 1 from public.games where id = 'pokopia')
     or exists (select 1 from public.app_pages where game_id = 'pokopia' and page_key = 'planner') then return; end if;
  if exists (select 1 from public.game_blocks where game_id = 'pokopia' and block_key = 'your-sheets') then
    raise exception 'Pokopia already has a Block called "your-sheets". Nothing was changed.';
  end if;

  insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position)
  select 'pokopia', 'planner', 'Planner', 'Planner', 'ClipboardList', 'slate', '', coalesce(max(position) + 1, 0) from public.app_pages where game_id = 'pokopia';
  insert into public.game_blocks (game_id, block_key, page_key, type, title, icon, plan_setup, position)
  select 'pokopia', 'your-sheets', 'planner', 'planner', 'Your sheets', 'ClipboardList', '{"sheets": true}'::jsonb, coalesce(max(position) + 1, 0)
  from public.game_blocks where game_id = 'pokopia';
end $$;

-- Readout (both should say true) ---------------------------------------------------------------------------------------
select
  exists (select 1 from public.app_pages where game_id = 'pokopia' and page_key = 'planner')                                as planner_page,
  exists (select 1 from public.game_blocks where game_id = 'pokopia' and page_key = 'planner' and type = 'planner'
          and plan_setup = '{"sheets": true}'::jsonb)                                                                       as sheets_block;
