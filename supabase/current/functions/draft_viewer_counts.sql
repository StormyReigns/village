-- Last changed by 20261024120000_draft_scores_invoker.sql
CREATE OR REPLACE FUNCTION public.draft_viewer_counts()
 RETURNS TABLE(draft_id uuid, viewers bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.draft_id, count(distinct v.viewer_key) from public.draft_views v group by v.draft_id
$function$;
