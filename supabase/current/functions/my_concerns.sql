-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.my_concerns()
 RETURNS TABLE(id bigint, ref text, card_id uuid, reason text, status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select c.id, c.ref, c.card_id, c.reason, c.status from public.concerns c
  where c.reporter_id = auth.uid() and c.kind = 'quick' and c.blur_mine and c.status <> 'withdrawn' order by c.id desc limit 1000
$function$;
