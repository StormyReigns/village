-- Last changed by 20261230200000_account_checks.sql
CREATE OR REPLACE FUNCTION public.only_discord_signups(event jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when event -> 'user' -> 'app_metadata' ->> 'provider' = 'discord' then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object('http_code', 403,
      'message', 'New villagers join with Discord. Email links are for villagers who already have an account.')) end
$function$;
