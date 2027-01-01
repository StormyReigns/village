-- Last changed by 20270125000000_rights_form.sql
-- Before that: 20270105000000_concerns.sql
CREATE OR REPLACE FUNCTION public.raise_rights_concern(p_name text, p_email text, p_work text, p_place text, p_statement text, p_device uuid, p_ref text DEFAULT NULL::text, p_card uuid DEFAULT NULL::uuid, p_message bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.keep_rights_form(p_name, p_email, p_work, p_place, p_statement, p_device, p_ref, p_card, p_message,
    auth.uid(), case when auth.uid() is null then public.concern_address() end, auth.uid() is not null)
$function$;
