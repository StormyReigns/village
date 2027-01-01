-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_reason(p_id bigint, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); c public.concerns%rowtype;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if p_reason is null or p_reason not in ('mine', 'copyright', 'personal', 'other') then raise exception 'Pick one of the reasons.' using errcode = 'P0001'; end if;
  if not public.count_write('concern_reason', me, 60, interval '1 hour') then raise exception 'Slow down a little.' using errcode = 'P0001'; end if;
  update public.concerns set reason = p_reason where id = p_id and reporter_id = me and kind = 'quick' and status = 'open' returning * into c;
  if c.id is null then raise exception 'That concern isn''t open any more.' using errcode = 'P0001'; end if;
  perform public.concern_log(null, 'concern_reason', c.game_id, (select x.owner from public.concern_pictures x where x.ref = c.ref), c.message_id, c.ref, p_reason);
end $function$;
