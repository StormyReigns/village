-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_address()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare h jsonb; a inet;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  a := btrim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1)))::inet;
  if a is null then return null; end if;
  if family(a) = 6 then a := network(set_masklen(a, 64)); end if;  -- one home or phone has a whole range of these
  return md5((select salt::text from public.concern_salt) || a::text)::uuid;
exception when others then
  raise warning 'A visitor''s address couldn''t be read: %', sqlerrm;
  return null;
end $function$;
