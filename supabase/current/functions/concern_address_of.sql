-- Last changed by 20270125000000_rights_form.sql
CREATE OR REPLACE FUNCTION public.concern_address_of(p_address text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a inet;
begin
  a := nullif(btrim(left(p_address, 100)), '')::inet;
  if a is null then return null; end if;
  if family(a) = 6 then a := network(set_masklen(a, 64)); end if;  -- one home or phone has a whole range of these
  return md5((select salt::text from public.concern_salt) || a::text)::uuid;
exception when others then
  raise warning 'A visitor''s address couldn''t be read: %', sqlerrm;
  return null;
end $function$;
