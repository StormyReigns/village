-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.pictures_out()
 RETURNS TABLE(ref text, state text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.ref, x.state from public.concern_pictures x where x.state <> 'shown' order by x.changed_at desc limit 5000
$function$;
