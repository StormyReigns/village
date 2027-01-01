-- Last changed by 20261231800000_closest_matches.sql
-- Before that: 20261231500000_search.sql
CREATE OR REPLACE FUNCTION public.search_chats(p_words text, p_here text DEFAULT NULL::text, p_only text DEFAULT NULL::text, p_open text[] DEFAULT '{}'::text[], p_answered boolean DEFAULT false, p_things boolean DEFAULT false, p_from uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id bigint, scope text, game_id text, thread_key text, about text, topic_key text, topic_name text, body text, spoiler boolean, best boolean, answered boolean, created_at timestamp with time zone, author_id uuid, username text, display_name text, avatar_url text, picture text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  every_word tsquery;
  term       tsquery;
begin
  foreach term in array public.chat_search_terms(p_words, false) loop
    every_word := case when every_word is null then term else every_word && term end;
  end loop;
  return query select * from public.chat_search_find(every_word, p_here, p_only, p_open, p_answered, p_things, p_from);
end $function$;
