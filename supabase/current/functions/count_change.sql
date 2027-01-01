-- Last changed by 20270127000000_votes_that_count.sql
CREATE OR REPLACE FUNCTION public.count_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.count_one(new);
  return null;
end $function$;
