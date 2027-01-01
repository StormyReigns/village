-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.chat_keep_place()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user in ('anon', 'authenticated')
     and (new.scope, new.game_id, new.thread_key, new.topic_id, new.author_id, new.kind, new.event, new.linked_draft_id)
         is distinct from (old.scope, old.game_id, old.thread_key, old.topic_id, old.author_id, old.kind, old.event, old.linked_draft_id) then
    raise exception 'A message stays where it was posted, as who posted it.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
