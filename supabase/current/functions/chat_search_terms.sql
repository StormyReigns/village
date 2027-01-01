-- Last changed by 20261231800000_closest_matches.sql
CREATE OR REPLACE FUNCTION public.chat_search_terms(p_words text, p_key boolean)
 RETURNS tsquery[]
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  typed text := btrim(public.chat_search_plain(left(p_words, 200)));
  terms tsquery[] := '{}';
  one   tsquery;
  w     text;
begin
  if char_length(coalesce(typed, '')) < 2 then return terms; end if;
  for w in select left(x, 40) from unnest((regexp_split_to_array(typed, '\s+'))[1:8]) x where x <> '' loop
    continue when p_key and numnode(plainto_tsquery('pg_catalog.english', w)) = 0;
    one := to_tsquery('pg_catalog.simple', '''' || replace(w, '\', '') || ''':*') || plainto_tsquery('pg_catalog.english', w);
    if numnode(one) > 0 and not one = any(terms) then terms := terms || one; end if;
  end loop;
  return terms;
end $function$;
