-- Last changed by 20261230200000_account_checks.sql
CREATE OR REPLACE FUNCTION public.tidy_name(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select nullif(btrim(regexp_replace(regexp_replace(left(t, 1000),
    '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]', ' ', 'g'), '\s+', ' ', 'g')), '')
$function$;
