-- Last changed by 20261101120000_chat_reactions_system.sql
CREATE OR REPLACE FUNCTION public.reaction_game()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.game_id := (select game_id from public.chat_messages where id = new.message_id);
  return new;
end $function$;
