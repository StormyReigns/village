-- Last changed by 20270201000000_trouble.sql
CREATE OR REPLACE FUNCTION public.serious_told(p_ids bigint[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.serious_calls set told_at = now() where flag_id = any (p_ids) and told_at is null;
$function$;
