-- Last changed by 20261231300000_safety_gaps.sql
CREATE OR REPLACE FUNCTION public.can_signal()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and not exists (
    select 1 from public.mutes m where m.profile_id = auth.uid() and m.game_id is null and m.lifted_at is null
      and (m.until is null or m.until > now()))
$function$;
