-- Last changed by 20261109120000_tier_lists_submit.sql
-- Before that: 20261109000000_tier_lists.sql
CREATE OR REPLACE FUNCTION public.remove_tier_reason(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g text; owner uuid; card uuid; words text;
begin
  select l.game_id, l.profile_id, tp.card_id, tp.reason into g, owner, card, words
  from public.tier_placements tp join public.tier_lists l on l.id = tp.list_id where tp.id = p;
  if g is null then raise exception 'That reason isn''t here.' using errcode = 'P0001'; end if;
  if not public.is_moderator(g) then raise exception 'Only a moderator can take it down.' using errcode = 'P0001'; end if;
  if words is not null then
    insert into public.tier_removed_reasons (profile_id, card_id, reason) values (owner, card, btrim(words)) on conflict do nothing;
    -- Gone everywhere for that player and piece at once (this row included), so a shared list's
    -- link stops showing the words before the player next saves.
    update public.tier_placements tp set removed_reason = coalesce(tp.reason, tp.removed_reason), reason = null
    from public.tier_lists l
    where tp.list_id = l.id and l.profile_id = owner and tp.card_id = card and btrim(tp.reason) = btrim(words);
  end if;
  update public.flags set status = 'resolved', handled_by = auth.uid(), handled_at = now()
  where tier_placement_id = p and status = 'open';
end $function$;
