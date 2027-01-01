-- Last changed by 20270131000000_visitor_reports.sql
CREATE OR REPLACE FUNCTION public.forget_visitors()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.visitor_reports v using public.flags f
  where f.id = v.flag_id and f.status <> 'open' and coalesce(f.handled_at, f.created_at) < now() - interval '14 days';
  delete from public.write_log w
  where w.kind in ('visitor_report_device', 'visitor_report_address', 'concern_device', 'concern_address', 'concern_blur_by') and w.at < now() - interval '1 day';
$function$;
