-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_line_rules()
 RETURNS TABLE(reactions integer, people integer, per_day integer, stale interval, milestones integer[])
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select 5,                    -- a busy comment has at least this many reactions...
         3,                    -- ...from at least this many different people
         3,                    -- lines per game in any 24 hours
         interval '2 days',    -- a line that waited longer than this is dropped
         array[100, 250, 500, 1000, 2500, 5000, 10000, 25000]  -- live entries worth a line
$function$;
