-- When a Tier list Block's community list last changed (docs/blocks/discord.md, share cards): the
-- newest change among the submitted lists that make it. Share cards show it as "Updated Dec 12".
-- Only a date: no names, no lists, nothing a visitor can't already work out from the tallies.
-- (A withdrawn list's copy is deleted, so withdrawing the newest list moves the date back to the
-- one before; the tallies and the card's version still change.)
create or replace function public.tier_list_stamp(g text, b text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(l.updated_at) from public.tier_lists l
  where l.game_id = g and l.block_key = b and l.kind = 'submitted'
$$;
grant execute on function public.tier_list_stamp(text, text) to anon, authenticated;
