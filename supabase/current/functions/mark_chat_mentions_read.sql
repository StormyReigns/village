-- Last changed by 20261222000000_chat_data.sql
CREATE OR REPLACE FUNCTION public.mark_chat_mentions_read(p_upto bigint DEFAULT NULL::bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  update public.chat_mentions set read_at = now()
  where profile_id = me and read_at is null and (p_upto is null or message_id <= p_upto);
  get diagnostics n = row_count;
  return n;
end $function$;
