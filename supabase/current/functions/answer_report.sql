-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.answer_report(p_flag bigint, p_wants boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_wants is null then raise exception 'Say yes or no.' using errcode = 'P0001'; end if;
  if not public.count_write('report_answer', me, 60, interval '1 hour') then
    raise exception 'Slow down a little: 60 answers an hour at most.' using errcode = 'P0001';
  end if;
  update public.flags set wants_update = p_wants where id = p_flag and reporter_id = me;
  if not found then raise exception 'That report isn''t yours.' using errcode = 'P0001'; end if;
  update public.inbox set payload = payload || jsonb_build_object('answer', p_wants), read_at = coalesce(read_at, now())
  where profile_id = me and type = 'report_sent' and payload ->> 'flag' = p_flag::text;
end $function$;
