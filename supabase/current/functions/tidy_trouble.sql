-- Last changed by 20270201000000_trouble.sql
CREATE OR REPLACE FUNCTION public.tidy_trouble()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.trouble where last_at < now() - interval '14 days';
$function$;
