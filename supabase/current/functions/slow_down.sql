-- Last changed by 20270104000000_limit_settings.sql
-- Before that: 20261021000000_workshop_live.sql, 20261021120000_moderation.sql, 20261101120000_chat_reactions_system.sql
CREATE OR REPLACE FUNCTION public.slow_down()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare recent int;
begin
  if tg_table_name = 'chat_messages' then
    if new.kind = 'system' then return new; end if;
    perform public.limit_hold('message', new.author_id, new.game_id);
    perform public.limit_hold('message_hour', new.author_id, new.game_id);
  else  -- flags: fixed, so reporting can't be switched off
    select count(*) into recent from public.flags
    where reporter_id = new.reporter_id and created_at > now() - interval '1 hour';
    if recent >= 20 then
      raise exception 'Slow down a little: 20 reports an hour at most.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $function$;
