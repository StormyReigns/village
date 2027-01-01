-- Last changed by 20261220100000_limits.sql
-- Before that: 20261020000000_init.sql
CREATE OR REPLACE FUNCTION public.wilson_lower(successes numeric, trials numeric, z numeric DEFAULT 1.96)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when trials <= 0 then 0 else
    greatest(0,
      ((successes / trials) + z * z / (2 * trials)
        - z * sqrt(((successes / trials) * (1 - successes / trials) + z * z / (4 * trials)) / trials))
      / (1 + z * z / trials))
  end
$function$;
