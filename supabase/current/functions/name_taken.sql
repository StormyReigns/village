-- Last changed by 20270124000000_one_name_each.sql
CREATE OR REPLACE FUNCTION public.name_taken(t text, who uuid, p_usernames boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text := public.name_key(t);
begin
  return k <> '' and (
    exists (select 1 from public.profiles p where public.name_key(p.display_name) = k and p.id is distinct from who and not public.is_seed(p.id))
    or (p_usernames and exists (select 1 from public.profiles p where public.name_key(p.username) = k and p.id is distinct from who and not public.is_seed(p.id))));
end $function$;
