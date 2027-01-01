-- Last changed by 20261231500000_search.sql
CREATE OR REPLACE FUNCTION public.chat_search_plain(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select regexp_replace(regexp_replace(regexp_replace(
    lower(normalize(coalesce(t, ''), NFKD)), '[\u0300-\u036f]', '', 'g'), '[''’]', '', 'g'), '[!-/:-@\[-`{-~]+', ' ', 'g')
$function$;
