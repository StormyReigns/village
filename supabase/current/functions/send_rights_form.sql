-- Last changed by 20270125000000_rights_form.sql
CREATE OR REPLACE FUNCTION public.send_rights_form(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid, p_ref text, p_card uuid, p_message bigint, p_address text, p_checked boolean)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.keep_rights_form(p_name, p_email, p_work, p_place, p_statement, p_device, p_ref, p_card, p_message,
    null, public.concern_address_of(p_address), coalesce(p_checked, false))
$function$;
