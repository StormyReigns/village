-- Last changed by 20261219300000_builder_credit.sql
CREATE OR REPLACE FUNCTION public.entry_credit(g text)
 RETURNS TABLE(card_id uuid, added_by uuid, fixed_by uuid[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with c as (select * from public.credit_drafts(g)),
  adders as (select distinct on (c.card_id) c.card_id, c.author_id from c where c.added order by c.card_id, c.decided_at),
  fixers as (
    select c.card_id, c.author_id, max(c.decided_at) as last
    from c left join adders a on a.card_id = c.card_id
    where c.live and not c.added and c.author_id is distinct from a.author_id
    group by c.card_id, c.author_id
  )
  select k.card_id, a.author_id,
         coalesce((select array_agg(f.author_id order by f.last desc, f.author_id) from fixers f where f.card_id = k.card_id), '{}')
  from (select card_id from adders union select card_id from fixers) k
  left join adders a on a.card_id = k.card_id
$function$;
