-- Last changed by 20270120000000_video_back.sql
CREATE OR REPLACE FUNCTION public.video_removal(vid videos)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when vid.status is distinct from 'removed' then null
    when vid.removed_by is not null and vid.removed_by is distinct from vid.added_by then 'staff'
    when vid.removed_by is null and exists (select 1 from public.mod_log l
      where l.action = 'video_removed' and l.ref = vid.id::text and l.at = vid.removed_at and l.actor is null) then 'staff'
    when vid.removed_by = auth.uid() then 'yours'
    else 'player' end
$function$;
