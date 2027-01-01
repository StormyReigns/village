-- Last changed by 20270201000000_trouble.sql
CREATE OR REPLACE FUNCTION public.staff_trouble()
 RETURNS TABLE(id bigint, browser boolean, name text, line text, stack text, path text, build text, first_at timestamp with time zone, last_at timestamp with time zone, times integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  if auth.uid() is null or not public.runs_village(auth.uid()) then
    raise exception 'This list is for the ArchMods and the Admin.' using errcode = 'P0001';
  end if;
  return query select t.id, t.browser, t.name, t.line, t.stack, t.path, t.build, t.first_at, t.last_at, t.times
    from public.trouble t where t.last_at > now() - interval '14 days' order by t.last_at desc, t.id desc limit 200;  -- all there can be: 100 of each side
end $function$;
