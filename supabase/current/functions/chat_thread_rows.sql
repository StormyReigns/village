-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_thread_rows(p_scope text, p_game text, p_key text)
 RETURNS SETOF chat_messages
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select m.* from public.chat_messages m
  where m.scope = p_scope and (m.game_id = p_game or (p_game is null and m.game_id is null))
    and case
      when p_key is null then m.thread_key is null and m.linked_draft_id is null
      else m.thread_key = p_key
        or (p_key like 'card:%' and (m.thread_key like 'draft:%' or (m.thread_key is null and m.linked_draft_id is not null))
            and public.chat_thread_of(m.thread_key, m.linked_draft_id) = p_key)
        or (p_key like 'draft:%' and m.thread_key is null and m.linked_draft_id::text = substr(p_key, 7))
    end
$function$;
