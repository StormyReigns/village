-- Last changed by 20261231400000_pins_and_saves.sql
CREATE OR REPLACE FUNCTION public.save_message(p_message bigint, p_on boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_on is null then raise exception 'Say whether to save it.' using errcode = 'P0001'; end if;
  if p_on = exists (select 1 from public.chat_saves s where s.profile_id = me and s.message_id = p_message) then return; end if;
  -- Only what you can read: not hidden, and made-up messages only for staff.
  if p_on and not exists (select 1 from public.chat_messages m where m.id = p_message and m.removed_at is null and m.kind = 'chat'
                            and (not public.is_seed(m.author_id) or public.is_staff())) then
    raise exception 'That message isn''t here any more.' using errcode = 'P0001';
  end if;
  if not public.count_write('chat_save', me, 120, interval '1 hour') then
    raise exception 'Slow down a little: 120 saves an hour at most.' using errcode = 'P0001';
  end if;
  if not p_on then
    delete from public.chat_saves s where s.profile_id = me and s.message_id = p_message;
    return;
  end if;
  if (select count(*) from public.chat_saves s where s.profile_id = me) >= 1000 then
    raise exception 'You have 1000 saved messages, the most there can be. Take one off first.' using errcode = 'P0001';
  end if;
  insert into public.chat_saves (profile_id, message_id) values (me, p_message) on conflict do nothing;
end $function$;
