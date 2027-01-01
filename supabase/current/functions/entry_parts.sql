-- Last changed by 20261219000000_merge_fixes.sql
CREATE OR REPLACE FUNCTION public.entry_parts(c jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select key as k, value as v from jsonb_each(case when jsonb_typeof(c) = 'object' then c else '{}'::jsonb end)
    where key not in ('stats', 'sections')
    union all
    select 'stats:' || key, value from jsonb_each(case when jsonb_typeof(c -> 'stats') = 'object' then c -> 'stats' else '{}'::jsonb end)
    union all
    select 'sections:' || (s ->> 'label'), s
    from jsonb_array_elements(case when jsonb_typeof(c -> 'sections') = 'array' then c -> 'sections' else '[]'::jsonb end) s
    where jsonb_typeof(s) = 'object' and s ->> 'label' is not null
      and (regexp_replace(coalesce(s ->> 'text', ''), '^\s+|\s+$', '', 'g') <> '' or (s - 'label' - 'text') <> '{}'::jsonb)
  ) x
$function$;
