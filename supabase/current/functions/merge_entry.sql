-- Last changed by 20261219000000_merge_fixes.sql
CREATE OR REPLACE FUNCTION public.merge_entry(base jsonb, mine jsonb, cur jsonb, OUT merged jsonb, OUT clashes text[])
 RETURNS record
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  bp jsonb := public.entry_parts(base);
  mp jsonb := public.entry_parts(mine);
  cp jsonb := public.entry_parts(cur);
  out_parts jsonb := public.entry_parts(cur);
  p text;
  secs jsonb := '[]'::jsonb;
  s jsonb;
  placed text[] := '{}';
begin
  clashes := '{}';
  for p in select k from (select jsonb_object_keys(bp) as k union select jsonb_object_keys(mp)) x order by k loop
    continue when public.part_value(bp -> p) is not distinct from public.part_value(mp -> p);
    if public.part_value(bp -> p) is distinct from public.part_value(cp -> p)
       and public.part_value(cp -> p) is distinct from public.part_value(mp -> p) then
      clashes := clashes || p;
    end if;
    if mp ? p then out_parts := out_parts || jsonb_build_object(p, mp -> p);
    else out_parts := out_parts - p;
    end if;
  end loop;

  -- Back into an entry: top-level keys, the stats map, then sections in the app's order, with
  -- ones this fix added after them, in its order.
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into merged
  from jsonb_each(out_parts) where key not like 'stats:%' and key not like 'sections:%';
  if cur ? 'stats' or mine ? 'stats' or exists (select 1 from jsonb_object_keys(out_parts) k where k like 'stats:%') then
    merged := merged || jsonb_build_object('stats', (select coalesce(jsonb_object_agg(substr(key, 7), value), '{}'::jsonb)
                                                     from jsonb_each(out_parts) where key like 'stats:%'));
  end if;
  for s in
    select e from jsonb_array_elements(case when jsonb_typeof(cur -> 'sections') = 'array' then cur -> 'sections' else '[]'::jsonb end) e
    union all
    select e from jsonb_array_elements(case when jsonb_typeof(mine -> 'sections') = 'array' then mine -> 'sections' else '[]'::jsonb end) e
  loop
    p := 'sections:' || (s ->> 'label');
    continue when s ->> 'label' is null or p = any(placed) or not out_parts ? p;
    secs := secs || jsonb_build_array(out_parts -> p);
    placed := placed || p;
  end loop;
  merged := merged || jsonb_build_object('sections', secs);
  if not merged ? 'categories' then merged := merged || jsonb_build_object('categories', '{}'::jsonb); end if;
end $function$;
