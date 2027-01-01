-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_file(p_bucket text, p_name text, p_belongs boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.concern_pictures x
    where x.ref = case when p_bucket = 'held-pictures' then p_name else p_bucket || '/' || p_name end
      and public.may_decide_concern(x.game_id, x.owner)
      and (not p_belongs or (x.state in ('removed', 'swapped')) = (p_bucket = 'held-pictures')))
$function$;
