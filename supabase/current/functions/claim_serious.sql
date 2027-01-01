-- Last changed by 20270201000000_trouble.sql
CREATE OR REPLACE FUNCTION public.claim_serious()
 RETURNS TABLE(flag_id bigint, reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('public.serious_calls'));
  if (select count(distinct c.told_at) from public.serious_calls c where c.told_at > now() - interval '1 hour') >= 20 then return; end if;
  return query
  with due as (
    select f.id, f.reason from public.flags f left join public.serious_calls c on c.flag_id = f.id
    where f.status = 'open' and public.serious_reason(f.reason) and c.told_at is null
      and (c.flag_id is null or c.claimed_at < now() - interval '5 minutes')
      and not exists (select 1 from public.profiles p where p.id = public.flag_about(f) and p.is_founder)
    order by f.id limit 200
  ), mine as (
    insert into public.serious_calls as s (flag_id) select d.id from due d
    on conflict (flag_id) do update set claimed_at = now() returning s.flag_id
  ) select d.id, d.reason from due d join mine m on m.flag_id = d.id order by d.id;
end $function$;
