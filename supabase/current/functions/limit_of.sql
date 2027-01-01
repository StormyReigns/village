-- Last changed by 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.limit_of(k text, who uuid, g text, OUT role text, OUT cap integer, OUT per interval, OUT here boolean, OUT apart text[])
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare d public.limit_kinds%rowtype; s public.limit_settings%rowtype; r text;
begin
  select * into d from public.limit_kinds x where x.kind = k;
  if d.kind is null then raise exception 'There is no limit called %.', k; end if;
  r := public.limit_role(k, who, g);
  role := r; per := d.per;
  select coalesce(array_agg(distinct x.game_id), '{}') into apart from public.limit_settings x where d.per_game and x.kind = k and x.game_id is not null;
  here := coalesce(g = any(apart), false);
  select * into s from public.limit_settings x where x.kind = k and x.role = r and (x.game_id is null or (here and x.game_id = g))
  order by x.game_id nulls last limit 1;
  cap := case when s.id is not null then s.amount else (d.normal ->> r)::int end;
end $function$;
