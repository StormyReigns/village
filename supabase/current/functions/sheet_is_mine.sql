-- Last changed by 20270112000000_sheets.sql
CREATE OR REPLACE FUNCTION public.sheet_is_mine(p_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.player_sheets s where s.id = p_id and s.profile_id = auth.uid())
$function$;
