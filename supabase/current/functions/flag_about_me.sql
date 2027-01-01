-- Last changed by 20261227000000_reports_reach_staff.sql
CREATE OR REPLACE FUNCTION public.flag_about_me(mid bigint, did uuid, qid uuid, vid uuid, tid uuid, cid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(public.flag_target_author(mid, did, qid, vid, tid, cid) = auth.uid(), false)
$function$;
