-- Last changed by 20261225000000_forum_lines.sql
CREATE OR REPLACE FUNCTION public.forum_line_builders(ids uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(b.who order by b.first, b.who), '[]'::jsonb) from (
    select x.who, min(x.rank) as first from (
      select d.author_id as who, 0 as rank from public.drafts d where d.id = any(ids)
      union all
      select c.profile_id, 1 from public.draft_credits c where c.draft_id = any(ids)) x
    group by x.who) b
$function$;
