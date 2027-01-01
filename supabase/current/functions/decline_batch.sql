-- Last changed by 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.decline_batch(batch uuid, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare b public.draft_batches;
begin
  select * into b from public.draft_batches where id = batch for update;
  if b.id is null then raise exception 'That batch no longer exists.' using errcode = 'P0001'; end if;
  if auth.uid() is null or not public.is_moderator(b.game_id) then
    raise exception 'Only this game''s moderators can decline a batch.' using errcode = 'P0001';
  end if;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(reason, ''))) < 3 then
    raise exception 'Say in a few words why, so they know what to fix.' using errcode = 'P0001';
  end if;
  update public.drafts set status = 'declined', decided_by = auth.uid(), decided_at = now(), decline_reason = left(trim(reason), 300)
  where batch_id = batch and status in ('checking', 'open', 'approved');
  update public.draft_batches set status = 'declined', decided_by = auth.uid(), decided_at = now(), decline_reason = left(trim(reason), 300)
  where id = batch returning * into b;
  perform public.batch_notes(b, 0, 0);
end $function$;
