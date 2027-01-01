-- Last changed by 20261219000000_merge_fixes.sql
CREATE OR REPLACE FUNCTION public.part_words(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p like 'stats:%' then 'Stats'
    when p like 'sections:%' then substr(p, 10)
    else coalesce(jsonb_build_object(
      'name', 'Name', 'icon', 'Picture', 'iconFrame', 'Picture framing', 'description', 'Description',
      'categories', 'Filters', 'routes', 'Appears on', 'perRoute', 'Route notes', 'stat', 'Key fact',
      'order', 'Order', 'spot', 'Pin', 'wiki', 'Wiki page', 'spoiler', 'Spoiler', 'flag', 'Confirmed',
      'source', 'Source', 'header', 'Tier card') ->> p, p) end
$function$;
