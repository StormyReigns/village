-- Game aliases: other names players search by (Matt, 2026-12-12: "finding the game you're after should be the
-- easiest thing in the world"). Searching "oot" on the front page found Hover Boots and Iron Boots but not Ocarina
-- of Time. A game's aliases ("oot", "zelda") make it the first result (src/lib/game-search.ts, docs/home.md).
--
-- Run order: any time after 20261130000000_games_in_db.sql. Safe to run twice: it adds the column only if it's
-- missing and fills the two games' aliases only while they're still empty. The site works before and after: until
-- this runs, Fortune's Weave and Ocarina take their aliases from src/data/games.ts. Afterwards, rebuild (an empty
-- commit), since games are cached for days.
--
-- What it changes:
-- 1. games gains aliases: up to 12, each 1 to 40 characters, lowercase. Empty by default.
-- 2. Fortune's Weave and Ocarina get the aliases src/data/games.ts has for them.
-- 3. Nothing else: who can read and edit games stays as it was (everyone reads listed games; a game's moderators
--    edit it). Builders can't set aliases from the Workshop yet: that's game settings' job, later.

-- 1. The column ----------------------------------------------------------------------------------------------
alter table public.games add column if not exists aliases text[] not null default '{}';

create or replace function public.game_aliases_ok(a text[]) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(cardinality(a), 0) <= 12
    and not exists (select 1 from unnest(a) x where x is null or char_length(x) not between 1 and 40 or x <> lower(x))
$$;

do $$
begin
  alter table public.games drop constraint if exists games_aliases_ok;
  alter table public.games add constraint games_aliases_ok check (public.game_aliases_ok(aliases));
end $$;

-- 2. The two games, as src/data/games.ts has them --------------------------------------------------------------
update public.games set aliases = array['fe', 'fire emblem', 'fefw']
where id = 'fortunes-weave' and aliases = '{}';
update public.games set aliases = array['oot', 'zelda', 'loz', 'tloz', 'legend of zelda']
where id = 'ocarina-of-time' and aliases = '{}';

-- Should show both games with their aliases.
select id, aliases from public.games order by popularity;
