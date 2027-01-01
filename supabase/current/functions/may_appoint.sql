-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.may_appoint(g text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select auth.uid() is not null and case when g is null
    then exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_founder)
    else public.runs_village(auth.uid()) end
$function$;
