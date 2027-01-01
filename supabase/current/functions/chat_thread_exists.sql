-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_thread_exists(p_scope text, p_game text, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.chat_place_ok(p_scope, p_game) and case
    when p_key is null then true
    when p_key like 'post:%' then exists (
      select 1 from public.chat_messages m
      where m.id::text = substr(p_key, 6) and m.topic_id is not null and m.thread_key = p_key
        and m.scope = p_scope and m.game_id is not distinct from p_game)
    when p_scope <> 'game' then false
    when p_key like 'card:%' then exists (select 1 from public.cards c where c.id::text = substr(p_key, 6) and c.game_id = p_game)
    when p_key like 'draft:%' then exists (select 1 from public.drafts d where d.id::text = substr(p_key, 7) and d.game_id = p_game)
    when p_key like 'block:%' then exists (select 1 from public.game_blocks b where b.game_id = p_game and b.block_key = substr(p_key, 7))
    when p_key like 'entry:%' then char_length(p_key) <= 200
    else false end
$function$;
