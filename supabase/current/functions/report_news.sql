-- Last changed by 20270101000000_mod_team.sql
-- Before that: 20261227000000_reports_reach_staff.sql
CREATE OR REPLACE FUNCTION public.report_news()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare place text;
begin
  begin
    if tg_op = 'INSERT' then
      perform public.report_notify(new);
    elsif tg_op = 'UPDATE' then
      update public.inbox set read_at = now() where type = 'report_new' and payload ->> 'flag' = new.id::text and read_at is null;
    else
      delete from public.inbox where type in ('report_new', 'report_sent') and payload ->> 'flag' = old.id::text;
    end if;
  exception when others then
    -- Never lose a report, or block handling one, over its notices.
    raise warning 'Notices for report % not updated: %', coalesce(new.id, old.id), sqlerrm;
  end;
  if tg_op = 'INSERT' then
    -- Apart from the staff's, so neither can stop the other. It names nobody.
    begin
      place := public.report_place(new);
      insert into public.inbox (profile_id, game_id, type, payload) values (new.reporter_id, new.game_id, 'report_sent', jsonb_build_object(
        'flag', new.id, 'reason', new.reason, 'where', place, 'title', 'Your report was sent',
        'body', 'Your report of ''' || case new.reason when 'spam' then 'Spam' when 'rude' then 'Rude or hurtful' when 'spoiler' then 'Unmarked spoiler'
          when 'wrong' then 'Wrong or made up' else 'Something else' end || ''' on ' || place
          || ' was sent to the Village Staff. They will review it and follow up when able.'));
    exception when others then
      raise warning 'Message to the reporter of % not sent: %', new.id, sqlerrm;
    end;
  end if;
  return null;
end $function$;
