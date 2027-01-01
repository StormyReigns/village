-- Last changed by 20261219000000_merge_fixes.sql
-- Before that: 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.ship_batch(batch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b       public.draft_batches;
  d       public.drafts;
  shipped int := 0;
  aside   int := 0;
begin
  select * into b from public.draft_batches where id = batch for update;
  if b.id is null then raise exception 'That batch no longer exists.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(b.game_id) then
    raise exception 'Only this game''s moderators can publish a batch.' using errcode = 'P0001';
  end if;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;

  for d in select * from public.drafts where batch_id = batch and status in ('checking', 'open', 'approved') order by created_at, id loop
    if d.card_id is null and exists (
      select 1 from public.cards c
      join public.card_pointers p on p.card_id = c.id and p.channel = 'stable'
      join public.card_revisions r on r.id = p.revision_id
      where c.game_id = d.game_id and c.block_key = d.block_key
        and lower(trim(r.content ->> 'name')) = lower(trim(d.content ->> 'name'))) then
      update public.drafts set batch_id = null where id = d.id;
      aside := aside + 1;
      continue;
    end if;
    -- One row that can't be published (a clash, an odd value) is set aside as its own Draft,
    -- and the rest still publish.
    begin
      perform public.ship_draft(d.id, false);
      shipped := shipped + 1;
    exception when others then
      update public.drafts set batch_id = null where id = d.id;
      aside := aside + 1;
    end;
  end loop;

  update public.draft_batches set status = 'stable', decided_by = auth.uid(), decided_at = now(), decline_reason = null
  where id = batch returning * into b;
  perform public.batch_notes(b, shipped, aside);
  return jsonb_build_object('shipped', shipped, 'aside', aside);
end $function$;
