-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_keeps(p_bucket text, p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_bucket = 'held-pictures' or exists (select 1 from public.concern_pictures x where x.ref = p_bucket || '/' || p_name
    and (x.state <> 'shown' or exists (select 1 from public.concerns c where c.ref = x.ref and c.status = 'open')))
$function$;
