-- Last changed by 20261219000000_merge_fixes.sql
CREATE OR REPLACE FUNCTION public.part_value(v jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when v is null or v in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'false'::jsonb) then null
    when jsonb_typeof(v) = 'string' then to_jsonb(nullif(regexp_replace(v #>> '{}', '^\s+|\s+$', '', 'g'), ''))
    when jsonb_typeof(v) = 'object' and v ? 'label' and v ? 'text' then
      v || jsonb_build_object('text', regexp_replace(coalesce(v ->> 'text', ''), '^\s+|\s+$', '', 'g'))
    else v end
$function$;
