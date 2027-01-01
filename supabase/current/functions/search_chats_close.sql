-- Last changed by 20261231800000_closest_matches.sql
CREATE OR REPLACE FUNCTION public.search_chats_close(p_words text, p_here text DEFAULT NULL::text, p_only text DEFAULT NULL::text, p_open text[] DEFAULT '{}'::text[], p_answered boolean DEFAULT false, p_things boolean DEFAULT false, p_from uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text, body text, spoiler boolean, best boolean, answered boolean, created_at timestamp with time zone, author_id uuid, username text, display_name text, avatar_url text, picture text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  terms tsquery[] := public.chat_search_terms(p_words, true);
  total int := cardinality(terms);
  tier tsquery[] := array_fill(null::tsquery, array[8]);  -- tier[k]: at least k of the words so far
  more  tsquery;
begin
  -- One word that isn't there has nothing closer.
  if total = 0 or (total = 1 and cardinality(public.chat_search_terms(p_words, false)) = 1) then return; end if;
  for i in 1..total loop
    for k in reverse i..2 loop
      more := tier[k - 1] && terms[i];
      tier[k] := case when tier[k] is null then more else tier[k] || more end;
    end loop;
    tier[1] := case when i = 1 then terms[1] else tier[1] || terms[i] end;
  end loop;
  for k in reverse total..(total + 1) / 2 loop
    return query select * from public.chat_search_find(tier[k], p_here, p_only, p_open, p_answered, p_things, p_from);
    if found then return; end if;
  end loop;
end $function$;
