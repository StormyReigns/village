-- Last changed by 20270128000000_serious_reports.sql
CREATE OR REPLACE FUNCTION public.flags_hold()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m public.chat_messages%rowtype; f public.flags;
begin
  f := case when tg_op = 'DELETE' then old else new end;
  begin
    if tg_op = 'INSERT' then
      perform public.hold_reported(f);
      return null;
    end if;
    select * into m from public.chat_messages where id = f.message_id for update;
    if m.held_at is null or exists (select 1 from public.flags x where x.message_id = m.id and x.status = 'open' and public.holding_reason(x.reason)) then return null; end if;
    if tg_op = 'UPDATE' and m.removed_at = m.held_at then
      update public.chat_messages set held_at = null, removed_at = null, removed_by = null where id = m.id;
      perform public.hold_news(m.id, 'Your message is back', 'The Village Staff read it, and it''s where you posted it.');
    else
      update public.chat_messages set held_at = null, removed_at = removed_at where id = m.id;
    end if;
  exception when others then
    -- Never lose a report, or block closing one, over its message.
    raise warning 'Message of report % not held or brought back: %', f.id, sqlerrm;
  end;
  return null;
end $function$;
