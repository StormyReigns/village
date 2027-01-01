-- Last changed by 20270101000000_mod_team.sql
CREATE OR REPLACE FUNCTION public.mod_note(p_action text, p_game text, p_target uuid, p_message bigint DEFAULT NULL::bigint, p_draft uuid DEFAULT NULL::uuid, p_flag bigint DEFAULT NULL::bigint, p_ref text DEFAULT NULL::text, p_subject text DEFAULT NULL::text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  insert into public.mod_log (actor, action, game_id, target, message_id, draft_id, flag_id, ref, subject, reason)
  values (auth.uid(), p_action, p_game, p_target, p_message, p_draft, p_flag, p_ref, left(p_subject, 200), left(nullif(btrim(p_reason), ''), 300))
$function$;
