-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.uncount_batch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  begin
    delete from public.counted_changes c using public.drafts d where d.id = c.draft_id and d.batch_id = new.id;
  exception when others then
    raise warning 'Sheet % still counts after it was undone: %', new.id, sqlerrm;
  end;
  return null;
end $function$;
