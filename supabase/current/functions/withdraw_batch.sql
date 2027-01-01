-- Last changed by 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.withdraw_batch(batch uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare b public.draft_batches;
begin
  select * into b from public.draft_batches where id = batch for update;
  if b.id is null or b.author_id is distinct from auth.uid() then
    raise exception 'Only the person who sent a batch can take it back.' using errcode = 'P0001';
  end if;
  if b.status <> 'open' then raise exception 'This batch has already been decided.' using errcode = 'P0001'; end if;
  update public.drafts set status = 'removed' where batch_id = batch and status in ('checking', 'open', 'approved');
  update public.draft_batches set status = 'removed' where id = batch;
end $function$;
