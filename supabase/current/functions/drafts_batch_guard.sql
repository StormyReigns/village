-- Last changed by 20261112000000_draft_batches.sql
CREATE OR REPLACE FUNCTION public.drafts_batch_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.batch_id is not null and current_user in ('anon', 'authenticated') then
    raise exception 'Rows join a batch only when it is sent.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
