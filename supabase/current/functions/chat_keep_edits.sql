-- Last changed by 20261224000000_own_messages.sql
CREATE OR REPLACE FUNCTION public.chat_keep_edits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.edited_at := null;
  elsif new.body is distinct from old.body then
    insert into public.chat_message_edits (message_id, body, replaced_by) values (old.id, old.body, auth.uid());
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;
  return new;
end $function$;
