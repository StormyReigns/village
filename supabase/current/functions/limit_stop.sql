-- Last changed by 20270104000000_limit_settings.sql
CREATE OR REPLACE FUNCTION public.limit_stop(k text, r text, cap integer, again timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d public.limit_kinds%rowtype; many text; span text; hint_text text;
begin
  select * into d from public.limit_kinds x where x.kind = k;
  if cap = 0 then raise exception '% is switched off right now.', d.doing using errcode = 'P0001'; end if;
  many := cap || ' ' || case when cap = 1 then d.one else d.many end;
  span := case d.per when interval '1 minute' then 'a minute' when interval '1 hour' then 'an hour' else 'a day' end;
  hint_text := coalesce('again:' || to_char(again at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '');
  if r = 'new' then raise exception 'New accounts can % % %.', d.verb, many, span using errcode = 'P0001', hint = hint_text; end if;
  raise exception 'Slow down a little: % % at most.', many, span using errcode = 'P0001', hint = hint_text;
end $function$;
