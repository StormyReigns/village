-- Last changed by 20261109120000_tier_lists_submit.sql
CREATE OR REPLACE FUNCTION public.tier_write(list uuid, pieces jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare owner uuid;
begin
  select profile_id into owner from public.tier_lists where id = list;
  delete from public.tier_placements tp where tp.list_id = list
    and not exists (select 1 from jsonb_array_elements(pieces) p where (p->>'card')::uuid = tp.card_id);
  insert into public.tier_placements (list_id, card_id, tier_key, position, reason)
  select list, (p->>'card')::uuid, p->>'tier', (o - 1)::int,
         case when exists (select 1 from public.tier_removed_reasons r
                           where r.profile_id = owner and r.card_id = (p->>'card')::uuid and r.reason = btrim(p->>'reason'))
              then null else nullif(btrim(p->>'reason'), '') end
  from jsonb_array_elements(pieces) with ordinality as x(p, o)
  on conflict (list_id, card_id) do update
    set tier_key = excluded.tier_key, position = excluded.position, reason = excluded.reason;
end $function$;
