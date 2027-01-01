-- Last changed by 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.concern_log(by_who uuid, act text, g text, p_owner uuid, mid bigint, p_ref text, say text, why text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.mod_log (actor, action, game_id, target, message_id, ref, subject, reason)
  values (by_who, act, g, p_owner, mid, p_ref, left(say, 200), left(nullif(btrim(why), ''), 300))
$function$;
